export interface KarnatakaDistrict {
  code: string;               // e.g. KA-06, KA-44
  numericCode: string;        // e.g. 06, 44
  uid: string;                // e.g. KA-DST-06, KA-DST-44
  name: string;               // Specific RTO / ARTO Office Name (e.g. Tumakuru, Tiptur)
  parentDistrictId: string;   // Administrative District Group ID (e.g. KA-PAR-TMK)
  parentDistrictName: string; // Administrative District Name (e.g. Tumakuru District)
  region: string;
  hqDivision: string;
}

export interface TollGateNode {
  id: string;
  name: string;
  highway: string;
  districtCode: string;
  cameraLabel: string;
}

export interface ParsedKarnatakaPlate {
  valid: boolean;
  isKarnataka: boolean;
  statePrefix: string;
  districtCode: string;
  districtUid: string;
  districtName: string;
  parentDistrictId: string;
  parentDistrictName: string;
  siblingRtoCodes: string[];
  region: string;
  series: string;
  seriesFirstLetter: string;
  digits: string;
  normalized: string;
  formatted: string;
  errorReason?: string;
}

// Tuple: [RTO_NUM, RTO_OFFICE_NAME, PARENT_DISTRICT_ID, PARENT_DISTRICT_NAME, DIVISION]
const RAW_DISTRICTS: Array<[string, string, string, string, string]> = [
  ['01', 'Bengaluru Central (Koramangala)', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['02', 'Bengaluru West (Rajajinagar)', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['03', 'Bengaluru East (Indiranagar)', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['04', 'Bengaluru North (Yeshwanthpur)', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['05', 'Bengaluru South (Jayanagar)', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['06', 'Tumakuru RTO', 'KA-PAR-TMK', 'Tumakuru District', 'Central Karnataka'],
  ['07', 'Kolar RTO', 'KA-PAR-KLR', 'Kolar District', 'Bengaluru Division'],
  ['08', 'Kolar Gold Fields (KGF) ARTO', 'KA-PAR-KLR', 'Kolar District', 'Bengaluru Division'],
  ['09', 'Mysuru West RTO', 'KA-PAR-MYS', 'Mysuru District', 'Mysuru Division'],
  ['10', 'Chamarajanagar RTO', 'KA-PAR-CMN', 'Chamarajanagar District', 'Mysuru Division'],
  ['11', 'Mandya RTO', 'KA-PAR-MDY', 'Mandya District', 'Mysuru Division'],
  ['12', 'Madikeri (Kodagu) RTO', 'KA-PAR-KDG', 'Kodagu District', 'Mysuru Division'],
  ['13', 'Hassan RTO', 'KA-PAR-HSN', 'Hassan District', 'Mysuru Division'],
  ['14', 'Shivamogga RTO', 'KA-PAR-SMG', 'Shivamogga District', 'Malnad Division'],
  ['15', 'Sagara ARTO', 'KA-PAR-SMG', 'Shivamogga District', 'Malnad Division'],
  ['16', 'Chitradurga RTO', 'KA-PAR-CTD', 'Chitradurga District', 'Central Karnataka'],
  ['17', 'Davanagere RTO', 'KA-PAR-DVG', 'Davanagere District', 'Central Karnataka'],
  ['18', 'Chikkamagaluru RTO', 'KA-PAR-CKM', 'Chikkamagaluru District', 'Malnad Division'],
  ['19', 'Mangaluru RTO', 'KA-PAR-DK', 'Dakshina Kannada District', 'Coastal Karnataka'],
  ['20', 'Udupi RTO', 'KA-PAR-UDP', 'Udupi District', 'Coastal Karnataka'],
  ['21', 'Puttur ARTO', 'KA-PAR-DK', 'Dakshina Kannada District', 'Coastal Karnataka'],
  ['22', 'Belagavi RTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
  ['23', 'Chikkodi ARTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
  ['24', 'Bailhongal ARTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
  ['25', 'Dharwad RTO', 'KA-PAR-DWD', 'Dharwad District', 'Kittur Karnataka'],
  ['26', 'Gadag RTO', 'KA-PAR-GDG', 'Gadag District', 'Kittur Karnataka'],
  ['27', 'Haveri RTO', 'KA-PAR-HVR', 'Haveri District', 'Kittur Karnataka'],
  ['28', 'Vijayapura RTO', 'KA-PAR-VJP', 'Vijayapura District', 'Kittur Karnataka'],
  ['29', 'Bagalkote RTO', 'KA-PAR-BGK', 'Bagalkote District', 'Kittur Karnataka'],
  ['30', 'Karwar RTO', 'KA-PAR-UK', 'Uttara Kannada District', 'Coastal Karnataka'],
  ['31', 'Sirsi ARTO', 'KA-PAR-UK', 'Uttara Kannada District', 'Coastal Karnataka'],
  ['32', 'Kalaburagi RTO', 'KA-PAR-KLB', 'Kalaburagi District', 'Kalyana Karnataka'],
  ['33', 'Yadgir RTO', 'KA-PAR-YDG', 'Yadgir District', 'Kalyana Karnataka'],
  ['34', 'Ballari RTO', 'KA-PAR-BLY', 'Ballari District', 'Kalyana Karnataka'],
  ['35', 'Hosapete (Vijayanagara) RTO', 'KA-PAR-VJN', 'Vijayanagara District', 'Kalyana Karnataka'],
  ['36', 'Raichur RTO', 'KA-PAR-RCR', 'Raichur District', 'Kalyana Karnataka'],
  ['37', 'Koppal RTO', 'KA-PAR-KPL', 'Koppal District', 'Kalyana Karnataka'],
  ['38', 'Bidar RTO', 'KA-PAR-BDR', 'Bidar District', 'Kalyana Karnataka'],
  ['39', 'Bhalki ARTO', 'KA-PAR-BDR', 'Bidar District', 'Kalyana Karnataka'],
  ['40', 'Chikkaballapura RTO', 'KA-PAR-CBP', 'Chikkaballapura District', 'Bengaluru Division'],
  ['41', 'Bengaluru Rajarajeshwari Nagar', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['42', 'Ramanagara RTO', 'KA-PAR-RMN', 'Ramanagara District', 'Bengaluru Division'],
  ['43', 'Devanahalli ARTO', 'KA-PAR-BLRR', 'Bengaluru Rural District', 'Bengaluru Division'],
  ['44', 'Tiptur ARTO', 'KA-PAR-TMK', 'Tumakuru District', 'Central Karnataka'],
  ['45', 'Hunsur ARTO', 'KA-PAR-MYS', 'Mysuru District', 'Mysuru Division'],
  ['46', 'Sakleshpura ARTO', 'KA-PAR-HSN', 'Hassan District', 'Mysuru Division'],
  ['47', 'Honnavar ARTO', 'KA-PAR-UK', 'Uttara Kannada District', 'Coastal Karnataka'],
  ['48', 'Jamkhandi ARTO', 'KA-PAR-BGK', 'Bagalkote District', 'Kittur Karnataka'],
  ['49', 'Gokak ARTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
  ['50', 'Bengaluru Yelahanka RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['51', 'Bengaluru Electronics City RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['52', 'Nelamangala ARTO', 'KA-PAR-BLRR', 'Bengaluru Rural District', 'Bengaluru Division'],
  ['53', 'Bengaluru K.R. Puram RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['54', 'Nagamangala ARTO', 'KA-PAR-MDY', 'Mandya District', 'Mysuru Division'],
  ['55', 'Mysuru East RTO', 'KA-PAR-MYS', 'Mysuru District', 'Mysuru Division'],
  ['56', 'Basavakalyan ARTO', 'KA-PAR-BDR', 'Bidar District', 'Kalyana Karnataka'],
  ['57', 'Shantinagar State Transport', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['58', 'Banashankari RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['59', 'Chandapura RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['60', 'R.T. Nagar RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['61', 'Marathahalli RTO', 'KA-PAR-BLRU', 'Bengaluru Urban District', 'Bengaluru Urban'],
  ['62', 'Surathkal ARTO', 'KA-PAR-DK', 'Dakshina Kannada District', 'Coastal Karnataka'],
  ['63', 'Hubballi RTO', 'KA-PAR-DWD', 'Dharwad District', 'Kittur Karnataka'],
  ['64', 'Madhugiri ARTO', 'KA-PAR-TMK', 'Tumakuru District', 'Central Karnataka'],
  ['65', 'Dandeli ARTO', 'KA-PAR-UK', 'Uttara Kannada District', 'Coastal Karnataka'],
  ['66', 'Tarikere ARTO', 'KA-PAR-CKM', 'Chikkamagaluru District', 'Malnad Division'],
  ['67', 'Chintamani ARTO', 'KA-PAR-CBP', 'Chikkaballapura District', 'Bengaluru Division'],
  ['68', 'Ranebennur ARTO', 'KA-PAR-HVR', 'Haveri District', 'Kittur Karnataka'],
  ['69', 'Ramdurg ARTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
  ['70', 'Bantwal ARTO', 'KA-PAR-DK', 'Dakshina Kannada District', 'Coastal Karnataka'],
  ['71', 'Athani ARTO', 'KA-PAR-BGM', 'Belagavi District', 'Kittur Karnataka'],
];

export const KARNATAKA_DISTRICTS: Record<string, KarnatakaDistrict> = Object.fromEntries(
  RAW_DISTRICTS.map(([num, name, parentDistrictId, parentDistrictName, region]) => {
    const code = `KA-${num}`;
    return [
      code,
      {
        code,
        numericCode: num,
        uid: `KA-DST-${num}`,
        name,
        parentDistrictId,
        parentDistrictName,
        region,
        hqDivision: `${parentDistrictName} Police Command`,
      },
    ];
  })
);

export const KARNATAKA_DISTRICT_LIST: KarnatakaDistrict[] = Object.values(KARNATAKA_DISTRICTS);

// Group all RTO codes belonging to the same administrative district (e.g. Tumakuru -> KA-06, KA-44, KA-64)
export const PARENT_DISTRICT_SIBLINGS: Record<string, string[]> = KARNATAKA_DISTRICT_LIST.reduce(
  (acc, item) => {
    if (!acc[item.parentDistrictId]) {
      acc[item.parentDistrictId] = [];
    }
    acc[item.parentDistrictId].push(item.code);
    return acc;
  },
  {} as Record<string, string[]>
);

export function getDistrictMeta(districtCode: string): {
  parentDistrictId: string;
  parentDistrictName: string;
  siblingRtoCodes: string[];
  rtoOfficeName: string;
} {
  const entry = KARNATAKA_DISTRICTS[districtCode];
  if (!entry) {
    return {
      parentDistrictId: 'UNKNOWN',
      parentDistrictName: 'Unknown District',
      siblingRtoCodes: [],
      rtoOfficeName: 'Unknown RTO',
    };
  }
  return {
    parentDistrictId: entry.parentDistrictId,
    parentDistrictName: entry.parentDistrictName,
    siblingRtoCodes: PARENT_DISTRICT_SIBLINGS[entry.parentDistrictId] || [entry.code],
    rtoOfficeName: entry.name,
  };
}

export const TOLL_GATES: TollGateNode[] = [
  {
    id: 'TG-NH48-NEL',
    name: 'Nelamangala Toll Plaza (NH-48)',
    highway: 'NH-48 Bengaluru–Tumakuru',
    districtCode: 'KA-52',
    cameraLabel: 'ANPR-CAM-04-NORTH',
  },
  {
    id: 'TG-NH48-TMK',
    name: 'Kyathsandra Tumakuru Toll (NH-48)',
    highway: 'NH-48 Tumakuru–Tiptur–Chitradurga',
    districtCode: 'KA-06',
    cameraLabel: 'ANPR-CAM-06-TMK',
  },
  {
    id: 'TG-BTPL-EC',
    name: 'Electronics City Elevated Toll (BTPL)',
    highway: 'Hosur Road Expressway',
    districtCode: 'KA-51',
    cameraLabel: 'ANPR-CAM-04-SOUTH',
  },
  {
    id: 'TG-NH44-DEV',
    name: 'Devanahalli Airport Toll (NH-44)',
    highway: 'NH-44 Hyderabad Corridor',
    districtCode: 'KA-43',
    cameraLabel: 'ANPR-CAM-12-AIRPORT',
  },
  {
    id: 'TG-NH275-MYS',
    name: 'Gananguru Expressway Toll (NH-275)',
    highway: 'Bengaluru–Mysuru Expressway',
    districtCode: 'KA-11',
    cameraLabel: 'ANPR-CAM-07-MYS',
  },
  {
    id: 'TG-NH66-HEJ',
    name: 'Hejamady Coastal Toll (NH-66)',
    highway: 'NH-66 Mangaluru–Udupi',
    districtCode: 'KA-20',
    cameraLabel: 'ANPR-CAM-02-COAST',
  },
  {
    id: 'TG-NH48-BEL',
    name: 'Hirebagewadi Toll Plaza (NH-48)',
    highway: 'NH-48 Hubballi–Belagavi',
    districtCode: 'KA-22',
    cameraLabel: 'ANPR-CAM-09-KITTUR',
  },
];

export interface CctvSampleFeed {
  id: string;
  title: string;
  tollGateId: string;
  tollGateName: string;
  imageUrl: string;
  expectedPlate: string;
  caption: string;
}

export const CCTV_SAMPLE_FEEDS: CctvSampleFeed[] = [
  {
    id: 'feed-ka01',
    title: 'Lane 04 · Tumakuru Rd Gantry',
    tollGateId: 'TG-NH48-NEL',
    tollGateName: 'Nelamangala Toll Plaza (NH-48)',
    imageUrl: '/src/assets/images/toll_cctv_ka01_suv_1797484147391.jpg',
    expectedPlate: 'KA-01-MJ-4821',
    caption: 'Dark grey SUV approaching barrier · KA-01 series',
  },
  {
    id: 'feed-ka09',
    title: 'Lane 04 · Dusk Expressway Capture',
    tollGateId: 'TG-NH275-MYS',
    tollGateName: 'Gananguru Expressway Toll (NH-275)',
    imageUrl: '/src/assets/images/toll_cctv_ka09_sedan_1797484147608.jpg',
    expectedPlate: 'KA-09-Z-7734',
    caption: 'White SUV at dusk illumination · KA-09 series',
  },
  {
    id: 'feed-ka19',
    title: 'Lane 04 · Coastal NH-66 Gantry',
    tollGateId: 'TG-NH66-HEJ',
    tollGateName: 'Hejamady Coastal Toll (NH-66)',
    imageUrl: '/src/assets/images/toll_cctv_ka19_commercial_1797484148307.jpg',
    expectedPlate: 'KA-19-AB-3309',
    caption: 'Yellow-plate commercial pickup · KA-19 series',
  },
  {
    id: 'feed-ka51',
    title: 'Lane 04 · BTPL Automated FASTag',
    tollGateId: 'TG-BTPL-EC',
    tollGateName: 'Electronics City Elevated Toll (BTPL)',
    imageUrl: '/src/assets/images/toll_cctv_ka51_clean_1797484147439.jpg',
    expectedPlate: 'KA-51-N-9042',
    caption: 'Silver compact hatchback · KA-51 series',
  },
];

export function parseKarnatakaPlate(rawInput: string): ParsedKarnatakaPlate {
  const cleaned = rawInput.toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (cleaned.length < 4) {
    return {
      valid: false,
      isKarnataka: false,
      statePrefix: cleaned.slice(0, 2) || '??',
      districtCode: 'INVALID',
      districtUid: 'UNASSIGNED',
      districtName: 'Invalid Format',
      parentDistrictId: 'UNASSIGNED',
      parentDistrictName: 'Invalid Format',
      siblingRtoCodes: [],
      region: 'Unknown',
      series: '',
      seriesFirstLetter: '',
      digits: '',
      normalized: cleaned,
      formatted: rawInput.toUpperCase().trim() || 'INVALID',
      errorReason: 'Registration string is too short to form a valid Indian plate.',
    };
  }

  const statePrefix = cleaned.slice(0, 2);
  if (statePrefix !== 'KA') {
    return {
      valid: false,
      isKarnataka: false,
      statePrefix,
      districtCode: `${statePrefix}-${cleaned.slice(2, 4)}`,
      districtUid: 'NON-KA-EXTERNAL',
      districtName: `Out-of-State (${statePrefix})`,
      parentDistrictId: 'NON-KA-EXTERNAL',
      parentDistrictName: `Out-of-State (${statePrefix})`,
      siblingRtoCodes: [],
      region: 'External Jurisdiction',
      series: '',
      seriesFirstLetter: '',
      digits: '',
      normalized: cleaned,
      formatted: cleaned,
      errorReason: `State code "${statePrefix}" is outside Karnataka (KA) jurisdiction.`,
    };
  }

  const match = cleaned.match(/^KA(0[1-9]|[1-6][0-9]|7[01])([A-Z]{1,3})(\d{1,4})$/);
  if (!match) {
    return {
      valid: false,
      isKarnataka: true,
      statePrefix: 'KA',
      districtCode: 'KA-??',
      districtUid: 'INVALID-KA-RTO',
      districtName: 'Invalid Karnataka RTO Pattern',
      parentDistrictId: 'INVALID-KA-RTO',
      parentDistrictName: 'Invalid Karnataka District',
      siblingRtoCodes: [],
      region: 'Karnataka',
      series: '',
      seriesFirstLetter: '',
      digits: '',
      normalized: cleaned,
      formatted: cleaned,
      errorReason: 'Must match Karnataka RTO format KA-01..71 followed by 1-3 letters and 1-4 digits (e.g. KA-06-MJ-4821).',
    };
  }

  const [, rtoNum, series, digits] = match;
  const districtCode = `KA-${rtoNum}`;
  const district = KARNATAKA_DISTRICTS[districtCode];
  const siblingRtoCodes = PARENT_DISTRICT_SIBLINGS[district.parentDistrictId] || [districtCode];

  return {
    valid: true,
    isKarnataka: true,
    statePrefix: 'KA',
    districtCode,
    districtUid: district.uid,
    districtName: district.name,
    parentDistrictId: district.parentDistrictId,
    parentDistrictName: district.parentDistrictName,
    siblingRtoCodes,
    region: district.region,
    series,
    seriesFirstLetter: series.charAt(0),
    digits,
    normalized: `KA${rtoNum}${series}${digits}`,
    formatted: `KA-${rtoNum}-${series}-${digits}`,
  };
}

export interface SeedVehicleTemplate {
  plate: string;
  caseType: 'MISSING' | 'CRIME_ESCAPED';
  firNumber: string;
  offenseSummary: string;
  vehicleModel: string;
  vehicleColor: string;
  policeStation: string;
  severity: 'CRITICAL' | 'HIGH';
}

export const SEED_KARNATAKA_VEHICLES: SeedVehicleTemplate[] = [
  // Core 4 CCTV-linked & Bengaluru Urban cases
  {
    plate: 'KA-01-MJ-4821',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0419',
    offenseSummary: 'Suspect getaway SUV linked to Koramangala armored cash van robbery; fled northbound toward NH-48.',
    vehicleModel: 'Mahindra XUV500',
    vehicleColor: 'Dark Grey',
    policeStation: 'Koramangala PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-09-Z-7734',
    caseType: 'MISSING',
    firNumber: 'FIR-MYS-2026-0182',
    offenseSummary: 'Owner reported stolen overnight from Saraswathipuram residence; last pinged near Mysuru Expressway.',
    vehicleModel: 'Mahindra XUV500',
    vehicleColor: 'Pearl White',
    policeStation: 'Saraswathipuram PS, Mysuru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-19-AB-3309',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-MNG-2026-0094',
    offenseSummary: 'Commercial pickup used in coastal warehouse burglary; escaped along NH-66 corridor.',
    vehicleModel: 'Mahindra Bolero Pik-Up',
    vehicleColor: 'White',
    policeStation: 'Bunder PS, Mangaluru',
    severity: 'CRITICAL',
  },
  // Tumakuru District (Unified: KA-06 Tumakuru + KA-44 Tiptur + KA-64 Madhugiri) across multiple alphabet series
  {
    plate: 'KA-06-G-5102',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-TMK-2026-0118',
    offenseSummary: 'Used in highway freight hijacking near Kyathsandra; escaped toward Sira bypass on NH-48.',
    vehicleModel: 'Tata Xenon',
    vehicleColor: 'White',
    policeStation: 'Kyathsandra PS, Tumakuru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-06-M-9210',
    caseType: 'MISSING',
    firNumber: 'FIR-TMK-2026-0204',
    offenseSummary: 'Owner reported missing from SIT Campus road parking; alert shared with KA-06, KA-44, and KA-64 checkpoints.',
    vehicleModel: 'Hyundai i20',
    vehicleColor: 'Red',
    policeStation: 'New Extension PS, Tumakuru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-06-Z-3481',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-TMK-2026-0317',
    offenseSummary: 'Fled after chain-snatching incident at B.H. Road; last sighted heading west toward Gubbi.',
    vehicleModel: 'Bajaj Pulsar 220',
    vehicleColor: 'Black',
    policeStation: 'Town PS, Tumakuru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-44-M-4402',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-TPT-2026-0067',
    offenseSummary: 'Tiptur APMC copra warehouse theft getaway vehicle; part of Tumakuru District coordinated blockade.',
    vehicleModel: 'Ashok Leyland Dost',
    vehicleColor: 'Beige',
    policeStation: 'Tiptur Town PS, Tumakuru District',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-44-P-1185',
    caseType: 'MISSING',
    firNumber: 'FIR-TPT-2026-0092',
    offenseSummary: 'Stolen SUV reported by Tiptur owner; routed to Tumakuru District HQ and NH-73 toll gates.',
    vehicleModel: 'Mahindra Scorpio',
    vehicleColor: 'Silver',
    policeStation: 'Tiptur Rural PS, Tumakuru District',
    severity: 'HIGH',
  },
  {
    plate: 'KA-64-A-7820',
    caseType: 'MISSING',
    firNumber: 'FIR-MDG-2026-0041',
    offenseSummary: 'Missing tractor-utility pickup reported near Madhugiri Fort road; Tumakuru District alert active.',
    vehicleModel: 'Mahindra Bolero',
    vehicleColor: 'White',
    policeStation: 'Madhugiri PS, Tumakuru District',
    severity: 'HIGH',
  },
  // Additional Bengaluru Urban series (multiple alphabets inside KA-01, KA-02, KA-03, KA-04, KA-05, KA-50, KA-51, KA-53)
  {
    plate: 'KA-01-AA-1920',
    caseType: 'MISSING',
    firNumber: 'FIR-BLR-2026-0110',
    offenseSummary: 'Stolen corporate sedan outside Madiwala Silk Board junction.',
    vehicleModel: 'Maruti Ciaz',
    vehicleColor: 'Silver',
    policeStation: 'Madiwala PS, Bengaluru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-01-Z-8832',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0640',
    offenseSummary: 'Suspect vehicle in ATM skimming gang escape; tracked across Outer Ring Road gantries.',
    vehicleModel: 'Skoda Rapid',
    vehicleColor: 'Blue',
    policeStation: 'HSR Layout PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-02-MG-4110',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0612',
    offenseSummary: 'Suspected involvement in Rajajinagar jewelry snatching and high-speed escape.',
    vehicleModel: 'Honda City',
    vehicleColor: 'Maroon',
    policeStation: 'Rajajinagar PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-03-NC-6190',
    caseType: 'MISSING',
    firNumber: 'FIR-BLR-2026-0527',
    offenseSummary: 'Reported missing by registered owner outside Indiranagar Metro; suspected plate tampering risk.',
    vehicleModel: 'Hyundai Creta',
    vehicleColor: 'Obsidian Black',
    policeStation: 'Indiranagar PS, Bengaluru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-04-K-5023',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0703',
    offenseSummary: 'Fled Yeshwanthpur industrial estate burglary scene heading onto Nelamangala expressway.',
    vehicleModel: 'Eicher Pro 2049',
    vehicleColor: 'Yellow',
    policeStation: 'Yeshwanthpur PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-05-MR-2214',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0308',
    offenseSummary: 'Hit-and-run involvement at Jayanagar 4th Block junction; vehicle absconding.',
    vehicleModel: 'Toyota Innova Crysta',
    vehicleColor: 'Silver',
    policeStation: 'Jayanagar Traffic PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-50-AA-7018',
    caseType: 'MISSING',
    firNumber: 'FIR-BLR-2026-0499',
    offenseSummary: 'Owner reported vehicle missing from Yelahanka New Town parking; airport toll alert issued.',
    vehicleModel: 'Suzuki Baleno',
    vehicleColor: 'Nexa Blue',
    policeStation: 'Yelahanka PS, Bengaluru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-51-AD-6631',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLR-2026-0745',
    offenseSummary: 'Electronics City Phase-2 robbery getaway hatchback; Hosur border alert.',
    vehicleModel: 'Tata Tiago',
    vehicleColor: 'White',
    policeStation: 'Electronics City PS, Bengaluru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-53-E-3094',
    caseType: 'MISSING',
    firNumber: 'FIR-BLR-2026-0581',
    offenseSummary: 'Stolen EV SUV from Whitefield ITPL corridor.',
    vehicleModel: 'Tata Nexon EV',
    vehicleColor: 'Teal',
    policeStation: 'Whitefield PS, Bengaluru',
    severity: 'HIGH',
  },
  // Mysuru District (KA-09 + KA-55 + KA-45)
  {
    plate: 'KA-09-A-4120',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-MYS-2026-0244',
    offenseSummary: 'Used in highway extortion along Mysuru Ring Road.',
    vehicleModel: 'Ford EcoSport',
    vehicleColor: 'Grey',
    policeStation: 'Vijayanagara PS, Mysuru',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-55-C-9901',
    caseType: 'MISSING',
    firNumber: 'FIR-MYS-2026-0278',
    offenseSummary: 'Missing sedan reported near Chamundi Foothills.',
    vehicleModel: 'Honda Amaze',
    vehicleColor: 'Silver',
    policeStation: 'Nazarbad PS, Mysuru',
    severity: 'HIGH',
  },
  // Dakshina Kannada & Udupi Coastal
  {
    plate: 'KA-19-E-8821',
    caseType: 'MISSING',
    firNumber: 'FIR-MNG-2026-0143',
    offenseSummary: 'Missing SUV from Kadri Park parking; flagged for Hejamady & Talapady toll gates.',
    vehicleModel: 'Hyundai Venue',
    vehicleColor: 'White',
    policeStation: 'Kadri PS, Mangaluru',
    severity: 'HIGH',
  },
  {
    plate: 'KA-21-M-2019',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-PTR-2026-0052',
    offenseSummary: 'Timber smuggling transit vehicle escaped from Puttur checkpoint.',
    vehicleModel: 'Mahindra Pik-Up',
    vehicleColor: 'White',
    policeStation: 'Puttur Town PS, Dakshina Kannada',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-20-N-6140',
    caseType: 'MISSING',
    firNumber: 'FIR-UDP-2026-0088',
    offenseSummary: 'Reported stolen near Manipal Tiger Circle.',
    vehicleModel: 'Maruti Swift',
    vehicleColor: 'Blue',
    policeStation: 'Manipal PS, Udupi',
    severity: 'HIGH',
  },
  // Belagavi & Dharwad (Kittur Karnataka)
  {
    plate: 'KA-22-P-8840',
    caseType: 'MISSING',
    firNumber: 'FIR-BGM-2026-0115',
    offenseSummary: 'Stolen sedan reported from Tilakwadi; lookout issued for Hirebagewadi toll plaza.',
    vehicleModel: 'Maruti Suzuki Dzire',
    vehicleColor: 'White',
    policeStation: 'Tilakwadi PS, Belagavi',
    severity: 'HIGH',
  },
  {
    plate: 'KA-49-F-3310',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-GKK-2026-0039',
    offenseSummary: 'Gokak industrial theft getaway utility van; Belagavi District border alert.',
    vehicleModel: 'Tata Ace',
    vehicleColor: 'White',
    policeStation: 'Gokak Town PS, Belagavi District',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-25-EB-5501',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-DWD-2026-0209',
    offenseSummary: 'Used in highway extortion and assault case near Hubballi bypass.',
    vehicleModel: 'Tata Safari',
    vehicleColor: 'Midnight Blue',
    policeStation: 'Vidyanagar PS, Hubballi',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-63-K-7190',
    caseType: 'MISSING',
    firNumber: 'FIR-HBL-2026-0157',
    offenseSummary: 'Stolen hatchback from Gokul Road Hubballi; Dharwad District combined lookout.',
    vehicleModel: 'Hyundai Grand i10',
    vehicleColor: 'Grey',
    policeStation: 'Gokul Road PS, Hubballi',
    severity: 'HIGH',
  },
  // Kalyana Karnataka & Central Karnataka
  {
    plate: 'KA-32-M-1947',
    caseType: 'MISSING',
    firNumber: 'FIR-KLB-2026-0071',
    offenseSummary: 'Missing vehicle complaint filed by owner near Sedam Road; interstate border alert active.',
    vehicleModel: 'Kia Seltos',
    vehicleColor: 'Graphite',
    policeStation: 'Brahmpur PS, Kalaburagi',
    severity: 'HIGH',
  },
  {
    plate: 'KA-34-A-9045',
    caseType: 'CRIME_ESCAPED',
    firNumber: 'FIR-BLY-2026-0133',
    offenseSummary: 'Illegal ore transport escort vehicle absconding near Toranagallu.',
    vehicleModel: 'Toyota Fortuner',
    vehicleColor: 'Black',
    policeStation: 'Gandhinagar PS, Ballari',
    severity: 'CRITICAL',
  },
  {
    plate: 'KA-14-N-4812',
    caseType: 'MISSING',
    firNumber: 'FIR-SMG-2026-0079',
    offenseSummary: 'Stolen MPV reported near Shivamogga bus terminal; Sagara ARTO border alert.',
    vehicleModel: 'Maruti Ertiga',
    vehicleColor: 'Silver',
    policeStation: 'Doddapete PS, Shivamogga',
    severity: 'HIGH',
  },
];
