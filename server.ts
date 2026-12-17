import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ANPR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    plateDetected: {
      type: 'boolean',
      description: 'Whether a vehicle registration number plate was detected in the image.',
    },
    rawPlateText: {
      type: 'string',
      description: 'Exact characters read from the vehicle license plate, e.g. KA 01 MJ 4821.',
    },
    normalizedPlate: {
      type: 'string',
      description: 'Uppercase alphanumeric plate text with no spaces or hyphens, e.g. KA01MJ4821.',
    },
    isKarnataka: {
      type: 'boolean',
      description: 'True only if the registration starts with KA (Karnataka state code).',
    },
    districtCode: {
      type: 'string',
      description: 'Karnataka RTO district code if applicable, e.g. KA-01, or UNKNOWN.',
    },
    vehicleType: {
      type: 'string',
      description: 'Detected vehicle category such as SUV, Sedan, Hatchback, Pickup Truck, Motorcycle, Bus, or Truck.',
    },
    vehicleColor: {
      type: 'string',
      description: 'Primary exterior color of the vehicle.',
    },
    plateStyle: {
      type: 'string',
      enum: ['WHITE_PRIVATE', 'YELLOW_COMMERCIAL', 'GREEN_EV', 'BLACK_RENTAL', 'OTHER'],
      description: 'Indian HSRP plate color classification.',
    },
    confidence: {
      type: 'number',
      description: 'OCR confidence score between 0 and 100.',
    },
    visualNotes: {
      type: 'string',
      description: 'Brief note about camera angle, lighting, plate legibility, or toll lane context.',
    },
  },
  required: [
    'plateDetected',
    'rawPlateText',
    'normalizedPlate',
    'isKarnataka',
    'districtCode',
    'vehicleType',
    'vehicleColor',
    'plateStyle',
    'confidence',
    'visualNotes',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ka-netra-anpr',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/anpr/analyze', async (req, res) => {
    try {
      const { imageBase64, mimeType, tollGateName } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        tollGateName?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing imageBase64 payload for ANPR analysis.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured in environment secrets. Please set it in Settings > Secrets.',
        });
        return;
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

      const prompt = [
        'You are a high-precision Automatic Number Plate Recognition (ANPR) engine for Karnataka State Police toll-gate and AI CCTV enforcement.',
        `Camera Location: ${tollGateName || 'Karnataka Highway Toll Gantry'}.`,
        'Inspect the vehicle in the foreground (ignore background vehicles or overhead gantry text if different from the primary vehicle plate).',
        'Extract the exact Indian registration number plate on the front or rear of the primary vehicle.',
        'Normalize the plate by uppercasing and removing spaces/hyphens (e.g., "KA 01 MJ 4821" -> "KA01MJ4821").',
        'Verify whether the state prefix is KA (Karnataka) and identify the 2-digit RTO code (e.g., KA-01).',
        'If a character is ambiguous (like 0 vs O, 1 vs I), use Indian HSRP syntax rules: 2-letter state + 2-digit RTO + 1-3 series letters + 1-4 digits.',
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'image',
            mime_type: safeMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'Respond strictly in JSON matching the requested schema. Do not invent characters if no license plate is visible.',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANPR_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'ANPR vision model returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ result: parsed });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ANPR analysis failed.';
      console.error('ANPR analysis error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KA-ANPR Command server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
