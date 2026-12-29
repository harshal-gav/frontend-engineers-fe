import { convertUsdToLocal, PRO_PRICE_USD, type CurrencyEstimate } from "./currency";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const FETCH_TIMEOUT_MS = 4000;

export const COUNTRY_TO_CURRENCY: Record<string, string> = {
  AD: "EUR",
  AE: "AED",
  AF: "AFN",
  AG: "XCD",
  AI: "XCD",
  AL: "ALL",
  AM: "AMD",
  AO: "AOA",
  AQ: "USD",
  AR: "ARS",
  AS: "USD",
  AT: "EUR",
  AU: "AUD",
  AW: "AWG",
  AX: "EUR",
  AZ: "AZN",
  BA: "BAM",
  BB: "BBD",
  BD: "BDT",
  BE: "EUR",
  BF: "XOF",
  BG: "EUR",
  BH: "BHD",
  BI: "BIF",
  BJ: "XOF",
  BL: "EUR",
  BM: "BMD",
  BN: "BND",
  BO: "BOB",
  BQ: "USD",
  BR: "BRL",
  BS: "BSD",
  BT: "BTN",
  BW: "BWP",
  BY: "BYN",
  BZ: "BZD",
  CA: "CAD",
  CC: "AUD",
  CD: "CDF",
  CF: "XAF",
  CG: "XAF",
  CH: "CHF",
  CI: "XOF",
  CK: "NZD",
  CL: "CLP",
  CM: "XAF",
  CN: "CNY",
  CO: "COP",
  CR: "CRC",
  CU: "CUP",
  CV: "CVE",
  CW: "XCG",
  CX: "AUD",
  CY: "EUR",
  CZ: "CZK",
  DE: "EUR",
  DJ: "DJF",
  DK: "DKK",
  DM: "XCD",
  DO: "DOP",
  DZ: "DZD",
  EC: "USD",
  EE: "EUR",
  EG: "EGP",
  EH: "MAD",
  ER: "ERN",
  ES: "EUR",
  ET: "ETB",
  FI: "EUR",
  FJ: "FJD",
  FK: "FKP",
  FM: "USD",
  FO: "DKK",
  FR: "EUR",
  GA: "XAF",
  GB: "GBP",
  GD: "XCD",
  GE: "GEL",
  GF: "EUR",
  GG: "GBP",
  GH: "GHS",
  GI: "GIP",
  GL: "DKK",
  GM: "GMD",
  GN: "GNF",
  GP: "EUR",
  GQ: "XAF",
  GR: "EUR",
  GS: "GBP",
  GT: "GTQ",
  GU: "USD",
  GW: "XOF",
  GY: "GYD",
  HK: "HKD",
  HN: "HNL",
  HR: "EUR",
  HT: "HTG",
  HU: "HUF",
  ID: "IDR",
  IE: "EUR",
  IL: "ILS",
  IM: "GBP",
  IN: "INR",
  IO: "USD",
  IQ: "IQD",
  IR: "IRR",
  IS: "ISK",
  IT: "EUR",
  JE: "GBP",
  JM: "JMD",
  JO: "JOD",
  JP: "JPY",
  KE: "KES",
  KG: "KGS",
  KH: "KHR",
  KI: "AUD",
  KM: "KMF",
  KN: "XCD",
  KP: "KPW",
  KR: "KRW",
  KW: "KWD",
  KY: "KYD",
  KZ: "KZT",
  LA: "LAK",
  LB: "LBP",
  LC: "XCD",
  LI: "CHF",
  LK: "LKR",
  LR: "LRD",
  LS: "LSL",
  LT: "EUR",
  LU: "EUR",
  LV: "EUR",
  LY: "LYD",
  MA: "MAD",
  MC: "EUR",
  MD: "MDL",
  ME: "EUR",
  MF: "EUR",
  MG: "MGA",
  MH: "USD",
  MK: "MKD",
  ML: "XOF",
  MM: "MMK",
  MN: "MNT",
  MO: "MOP",
  MP: "USD",
  MQ: "EUR",
  MR: "MRU",
  MS: "XCD",
  MT: "EUR",
  MU: "MUR",
  MV: "MVR",
  MW: "MWK",
  MX: "MXN",
  MY: "MYR",
  MZ: "MZN",
  NA: "NAD",
  NC: "XPF",
  NE: "XOF",
  NF: "AUD",
  NG: "NGN",
  NI: "NIO",
  NL: "EUR",
  NO: "NOK",
  NP: "NPR",
  NR: "AUD",
  NU: "NZD",
  NZ: "NZD",
  OM: "OMR",
  PA: "PAB",
  PE: "PEN",
  PF: "XPF",
  PG: "PGK",
  PH: "PHP",
  PK: "PKR",
  PL: "PLN",
  PM: "EUR",
  PN: "NZD",
  PR: "USD",
  PS: "ILS",
  PT: "EUR",
  PW: "USD",
  PY: "PYG",
  QA: "QAR",
  RE: "EUR",
  RO: "RON",
  RS: "RSD",
  RU: "RUB",
  RW: "RWF",
  SA: "SAR",
  SB: "SBD",
  SC: "SCR",
  SD: "SDG",
  SE: "SEK",
  SG: "SGD",
  SH: "SHP",
  SI: "EUR",
  SJ: "NOK",
  SK: "EUR",
  SL: "SLE",
  SM: "EUR",
  SN: "XOF",
  SO: "SOS",
  SR: "SRD",
  SS: "SSP",
  ST: "STN",
  SV: "USD",
  SX: "XCG",
  SY: "SYP",
  SZ: "SZL",
  TC: "USD",
  TD: "XAF",
  TF: "EUR",
  TG: "XOF",
  TH: "THB",
  TJ: "TJS",
  TK: "NZD",
  TL: "USD",
  TM: "TMT",
  TN: "TND",
  TO: "TOP",
  TR: "TRY",
  TT: "TTD",
  TV: "AUD",
  TW: "TWD",
  TZ: "TZS",
  UA: "UAH",
  UG: "UGX",
  UM: "USD",
  US: "USD",
  UY: "UYU",
  UZ: "UZS",
  VA: "EUR",
  VC: "XCD",
  VE: "VES",
  VG: "USD",
  VI: "USD",
  VN: "VND",
  VU: "VUV",
  WF: "XPF",
  WS: "WST",
  XK: "EUR",
  YE: "YER",
  YT: "EUR",
  ZA: "ZAR",
  ZM: "ZMW",
  ZW: "ZWG",
};

export const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  "Africa/Abidjan": "CI",
  "Africa/Accra": "GH",
  "Africa/Addis_Ababa": "ET",
  "Africa/Algiers": "DZ",
  "Africa/Asmara": "ER",
  "Africa/Asmera": "ER",
  "Africa/Bamako": "ML",
  "Africa/Bangui": "CF",
  "Africa/Banjul": "GM",
  "Africa/Bissau": "GW",
  "Africa/Blantyre": "MW",
  "Africa/Brazzaville": "CG",
  "Africa/Bujumbura": "BI",
  "Africa/Cairo": "EG",
  "Africa/Casablanca": "MA",
  "Africa/Ceuta": "ES",
  "Africa/Conakry": "GN",
  "Africa/Dakar": "SN",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Djibouti": "DJ",
  "Africa/Douala": "CM",
  "Africa/El_Aaiun": "EH",
  "Africa/Freetown": "SL",
  "Africa/Gaborone": "BW",
  "Africa/Harare": "ZW",
  "Africa/Johannesburg": "ZA",
  "Africa/Juba": "SS",
  "Africa/Kampala": "UG",
  "Africa/Khartoum": "SD",
  "Africa/Kigali": "RW",
  "Africa/Kinshasa": "CD",
  "Africa/Lagos": "NG",
  "Africa/Libreville": "GA",
  "Africa/Lome": "TG",
  "Africa/Luanda": "AO",
  "Africa/Lubumbashi": "CD",
  "Africa/Lusaka": "ZM",
  "Africa/Malabo": "GQ",
  "Africa/Maputo": "MZ",
  "Africa/Maseru": "LS",
  "Africa/Mbabane": "SZ",
  "Africa/Mogadishu": "SO",
  "Africa/Monrovia": "LR",
  "Africa/Nairobi": "KE",
  "Africa/Ndjamena": "TD",
  "Africa/Niamey": "NE",
  "Africa/Nouakchott": "MR",
  "Africa/Ouagadougou": "BF",
  "Africa/Porto-Novo": "BJ",
  "Africa/Sao_Tome": "ST",
  "Africa/Tripoli": "LY",
  "Africa/Tunis": "TN",
  "Africa/Windhoek": "NA",
  "America/Adak": "US",
  "America/Anchorage": "US",
  "America/Anguilla": "AI",
  "America/Antigua": "AG",
  "America/Araguaina": "BR",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Argentina/Catamarca": "AR",
  "America/Argentina/Cordoba": "AR",
  "America/Argentina/Jujuy": "AR",
  "America/Argentina/La_Rioja": "AR",
  "America/Argentina/Mendoza": "AR",
  "America/Argentina/Rio_Gallegos": "AR",
  "America/Argentina/Salta": "AR",
  "America/Argentina/San_Juan": "AR",
  "America/Argentina/San_Luis": "AR",
  "America/Argentina/Tucuman": "AR",
  "America/Argentina/Ushuaia": "AR",
  "America/Aruba": "AW",
  "America/Asuncion": "PY",
  "America/Atikokan": "CA",
  "America/Bahia": "BR",
  "America/Bahia_Banderas": "MX",
  "America/Barbados": "BB",
  "America/Belem": "BR",
  "America/Belize": "BZ",
  "America/Blanc-Sablon": "CA",
  "America/Boa_Vista": "BR",
  "America/Bogota": "CO",
  "America/Boise": "US",
  "America/Buenos_Aires": "AR",
  "America/Cambridge_Bay": "CA",
  "America/Campo_Grande": "BR",
  "America/Cancun": "MX",
  "America/Caracas": "VE",
  "America/Catamarca": "AR",
  "America/Cayenne": "GF",
  "America/Cayman": "KY",
  "America/Chicago": "US",
  "America/Chihuahua": "MX",
  "America/Ciudad_Juarez": "MX",
  "America/Coral_Harbour": "CA",
  "America/Cordoba": "AR",
  "America/Costa_Rica": "CR",
  "America/Coyhaique": "CL",
  "America/Creston": "CA",
  "America/Cuiaba": "BR",
  "America/Curacao": "CW",
  "America/Danmarkshavn": "GL",
  "America/Dawson": "CA",
  "America/Dawson_Creek": "CA",
  "America/Denver": "US",
  "America/Detroit": "US",
  "America/Dominica": "DM",
  "America/Edmonton": "CA",
  "America/Eirunepe": "BR",
  "America/El_Salvador": "SV",
  "America/Fort_Nelson": "CA",
  "America/Fortaleza": "BR",
  "America/Glace_Bay": "CA",
  "America/Godthab": "GL",
  "America/Goose_Bay": "CA",
  "America/Grand_Turk": "TC",
  "America/Grenada": "GD",
  "America/Guadeloupe": "GP",
  "America/Guatemala": "GT",
  "America/Guayaquil": "EC",
  "America/Guyana": "GY",
  "America/Halifax": "CA",
  "America/Havana": "CU",
  "America/Hermosillo": "MX",
  "America/Indiana/Indianapolis": "US",
  "America/Indiana/Knox": "US",
  "America/Indiana/Marengo": "US",
  "America/Indiana/Petersburg": "US",
  "America/Indiana/Tell_City": "US",
  "America/Indiana/Vevay": "US",
  "America/Indiana/Vincennes": "US",
  "America/Indiana/Winamac": "US",
  "America/Indianapolis": "US",
  "America/Inuvik": "CA",
  "America/Iqaluit": "CA",
  "America/Jamaica": "JM",
  "America/Jujuy": "AR",
  "America/Juneau": "US",
  "America/Kentucky/Louisville": "US",
  "America/Kentucky/Monticello": "US",
  "America/Kralendijk": "BQ",
  "America/La_Paz": "BO",
  "America/Lima": "PE",
  "America/Los_Angeles": "US",
  "America/Louisville": "US",
  "America/Lower_Princes": "SX",
  "America/Maceio": "BR",
  "America/Managua": "NI",
  "America/Manaus": "BR",
  "America/Marigot": "MF",
  "America/Martinique": "MQ",
  "America/Matamoros": "MX",
  "America/Mazatlan": "MX",
  "America/Mendoza": "AR",
  "America/Menominee": "US",
  "America/Merida": "MX",
  "America/Metlakatla": "US",
  "America/Mexico_City": "MX",
  "America/Miquelon": "PM",
  "America/Moncton": "CA",
  "America/Monterrey": "MX",
  "America/Montevideo": "UY",
  "America/Montreal": "CA",
  "America/Montserrat": "MS",
  "America/Nassau": "BS",
  "America/New_York": "US",
  "America/Nome": "US",
  "America/Noronha": "BR",
  "America/North_Dakota/Beulah": "US",
  "America/North_Dakota/Center": "US",
  "America/North_Dakota/New_Salem": "US",
  "America/Nuuk": "GL",
  "America/Ojinaga": "MX",
  "America/Panama": "PA",
  "America/Paramaribo": "SR",
  "America/Phoenix": "US",
  "America/Port_of_Spain": "TT",
  "America/Port-au-Prince": "HT",
  "America/Porto_Velho": "BR",
  "America/Puerto_Rico": "PR",
  "America/Punta_Arenas": "CL",
  "America/Rankin_Inlet": "CA",
  "America/Recife": "BR",
  "America/Regina": "CA",
  "America/Resolute": "CA",
  "America/Rio_Branco": "BR",
  "America/Santarem": "BR",
  "America/Santiago": "CL",
  "America/Santo_Domingo": "DO",
  "America/Sao_Paulo": "BR",
  "America/Scoresbysund": "GL",
  "America/Sitka": "US",
  "America/St_Barthelemy": "BL",
  "America/St_Johns": "CA",
  "America/St_Kitts": "KN",
  "America/St_Lucia": "LC",
  "America/St_Thomas": "VI",
  "America/St_Vincent": "VC",
  "America/Swift_Current": "CA",
  "America/Tegucigalpa": "HN",
  "America/Thule": "GL",
  "America/Tijuana": "MX",
  "America/Toronto": "CA",
  "America/Tortola": "VG",
  "America/Vancouver": "CA",
  "America/Whitehorse": "CA",
  "America/Winnipeg": "CA",
  "America/Yakutat": "US",
  "Antarctica/Casey": "AQ",
  "Antarctica/Davis": "AQ",
  "Antarctica/DumontDUrville": "AQ",
  "Antarctica/Macquarie": "AU",
  "Antarctica/Mawson": "AQ",
  "Antarctica/McMurdo": "AQ",
  "Antarctica/Palmer": "AQ",
  "Antarctica/Rothera": "AQ",
  "Antarctica/Syowa": "AQ",
  "Antarctica/Troll": "AQ",
  "Antarctica/Vostok": "AQ",
  "Arctic/Longyearbyen": "SJ",
  "Asia/Aden": "YE",
  "Asia/Almaty": "KZ",
  "Asia/Amman": "JO",
  "Asia/Anadyr": "RU",
  "Asia/Aqtau": "KZ",
  "Asia/Aqtobe": "KZ",
  "Asia/Ashgabat": "TM",
  "Asia/Atyrau": "KZ",
  "Asia/Baghdad": "IQ",
  "Asia/Bahrain": "BH",
  "Asia/Baku": "AZ",
  "Asia/Bangkok": "TH",
  "Asia/Barnaul": "RU",
  "Asia/Beirut": "LB",
  "Asia/Bishkek": "KG",
  "Asia/Brunei": "BN",
  "Asia/Calcutta": "IN",
  "Asia/Chita": "RU",
  "Asia/Chongqing": "CN",
  "Asia/Colombo": "LK",
  "Asia/Dacca": "BD",
  "Asia/Damascus": "SY",
  "Asia/Dhaka": "BD",
  "Asia/Dili": "TL",
  "Asia/Dubai": "AE",
  "Asia/Dushanbe": "TJ",
  "Asia/Famagusta": "CY",
  "Asia/Gaza": "PS",
  "Asia/Hebron": "PS",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Hong_Kong": "HK",
  "Asia/Hovd": "MN",
  "Asia/Irkutsk": "RU",
  "Asia/Jakarta": "ID",
  "Asia/Jayapura": "ID",
  "Asia/Jerusalem": "IL",
  "Asia/Kabul": "AF",
  "Asia/Kamchatka": "RU",
  "Asia/Karachi": "PK",
  "Asia/Kathmandu": "NP",
  "Asia/Katmandu": "NP",
  "Asia/Khandyga": "RU",
  "Asia/Kolkata": "IN",
  "Asia/Krasnoyarsk": "RU",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Kuching": "MY",
  "Asia/Kuwait": "KW",
  "Asia/Macao": "MO",
  "Asia/Macau": "MO",
  "Asia/Magadan": "RU",
  "Asia/Makassar": "ID",
  "Asia/Manila": "PH",
  "Asia/Muscat": "OM",
  "Asia/Nicosia": "CY",
  "Asia/Novokuznetsk": "RU",
  "Asia/Novosibirsk": "RU",
  "Asia/Omsk": "RU",
  "Asia/Oral": "KZ",
  "Asia/Phnom_Penh": "KH",
  "Asia/Pontianak": "ID",
  "Asia/Pyongyang": "KP",
  "Asia/Qatar": "QA",
  "Asia/Qostanay": "KZ",
  "Asia/Qyzylorda": "KZ",
  "Asia/Rangoon": "MM",
  "Asia/Riyadh": "SA",
  "Asia/Saigon": "VN",
  "Asia/Sakhalin": "RU",
  "Asia/Samarkand": "UZ",
  "Asia/Seoul": "KR",
  "Asia/Shanghai": "CN",
  "Asia/Singapore": "SG",
  "Asia/Srednekolymsk": "RU",
  "Asia/Taipei": "TW",
  "Asia/Tashkent": "UZ",
  "Asia/Tbilisi": "GE",
  "Asia/Tehran": "IR",
  "Asia/Tel_Aviv": "IL",
  "Asia/Thimbu": "BT",
  "Asia/Thimphu": "BT",
  "Asia/Tokyo": "JP",
  "Asia/Tomsk": "RU",
  "Asia/Ujung_Pandang": "ID",
  "Asia/Ulaanbaatar": "MN",
  "Asia/Ulan_Bator": "MN",
  "Asia/Urumqi": "CN",
  "Asia/Ust-Nera": "RU",
  "Asia/Vientiane": "LA",
  "Asia/Vladivostok": "RU",
  "Asia/Yakutsk": "RU",
  "Asia/Yangon": "MM",
  "Asia/Yekaterinburg": "RU",
  "Asia/Yerevan": "AM",
  "Atlantic/Azores": "PT",
  "Atlantic/Bermuda": "BM",
  "Atlantic/Canary": "ES",
  "Atlantic/Cape_Verde": "CV",
  "Atlantic/Faeroe": "FO",
  "Atlantic/Faroe": "FO",
  "Atlantic/Madeira": "PT",
  "Atlantic/Reykjavik": "IS",
  "Atlantic/South_Georgia": "GS",
  "Atlantic/St_Helena": "SH",
  "Atlantic/Stanley": "FK",
  "Australia/Adelaide": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Broken_Hill": "AU",
  "Australia/Canberra": "AU",
  "Australia/Darwin": "AU",
  "Australia/Eucla": "AU",
  "Australia/Hobart": "AU",
  "Australia/Lindeman": "AU",
  "Australia/Lord_Howe": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Perth": "AU",
  "Australia/Sydney": "AU",
  "Europe/Amsterdam": "NL",
  "Europe/Andorra": "AD",
  "Europe/Astrakhan": "RU",
  "Europe/Athens": "GR",
  "Europe/Belfast": "GB",
  "Europe/Belgrade": "RS",
  "Europe/Berlin": "DE",
  "Europe/Bratislava": "SK",
  "Europe/Brussels": "BE",
  "Europe/Bucharest": "RO",
  "Europe/Budapest": "HU",
  "Europe/Busingen": "DE",
  "Europe/Chisinau": "MD",
  "Europe/Copenhagen": "DK",
  "Europe/Dublin": "IE",
  "Europe/Gibraltar": "GI",
  "Europe/Guernsey": "GG",
  "Europe/Helsinki": "FI",
  "Europe/Isle_of_Man": "IM",
  "Europe/Istanbul": "TR",
  "Europe/Jersey": "JE",
  "Europe/Kaliningrad": "RU",
  "Europe/Kiev": "UA",
  "Europe/Kirov": "RU",
  "Europe/Kyiv": "UA",
  "Europe/Lisbon": "PT",
  "Europe/Ljubljana": "SI",
  "Europe/London": "GB",
  "Europe/Luxembourg": "LU",
  "Europe/Madrid": "ES",
  "Europe/Malta": "MT",
  "Europe/Mariehamn": "AX",
  "Europe/Minsk": "BY",
  "Europe/Monaco": "MC",
  "Europe/Moscow": "RU",
  "Europe/Oslo": "NO",
  "Europe/Paris": "FR",
  "Europe/Podgorica": "ME",
  "Europe/Prague": "CZ",
  "Europe/Riga": "LV",
  "Europe/Rome": "IT",
  "Europe/Samara": "RU",
  "Europe/San_Marino": "SM",
  "Europe/Sarajevo": "BA",
  "Europe/Saratov": "RU",
  "Europe/Simferopol": "UA",
  "Europe/Skopje": "MK",
  "Europe/Sofia": "BG",
  "Europe/Stockholm": "SE",
  "Europe/Tallinn": "EE",
  "Europe/Tirane": "AL",
  "Europe/Ulyanovsk": "RU",
  "Europe/Vaduz": "LI",
  "Europe/Vatican": "VA",
  "Europe/Vienna": "AT",
  "Europe/Vilnius": "LT",
  "Europe/Volgograd": "RU",
  "Europe/Warsaw": "PL",
  "Europe/Zagreb": "HR",
  "Europe/Zurich": "CH",
  "Indian/Antananarivo": "MG",
  "Indian/Chagos": "IO",
  "Indian/Christmas": "CX",
  "Indian/Cocos": "CC",
  "Indian/Comoro": "KM",
  "Indian/Kerguelen": "TF",
  "Indian/Mahe": "SC",
  "Indian/Maldives": "MV",
  "Indian/Mauritius": "MU",
  "Indian/Mayotte": "YT",
  "Indian/Reunion": "RE",
  "Pacific/Apia": "WS",
  "Pacific/Auckland": "NZ",
  "Pacific/Bougainville": "PG",
  "Pacific/Chatham": "NZ",
  "Pacific/Chuuk": "FM",
  "Pacific/Easter": "CL",
  "Pacific/Efate": "VU",
  "Pacific/Enderbury": "KI",
  "Pacific/Fakaofo": "TK",
  "Pacific/Fiji": "FJ",
  "Pacific/Funafuti": "TV",
  "Pacific/Galapagos": "EC",
  "Pacific/Gambier": "PF",
  "Pacific/Guadalcanal": "SB",
  "Pacific/Guam": "GU",
  "Pacific/Honolulu": "US",
  "Pacific/Kanton": "KI",
  "Pacific/Kiritimati": "KI",
  "Pacific/Kosrae": "FM",
  "Pacific/Kwajalein": "MH",
  "Pacific/Majuro": "MH",
  "Pacific/Marquesas": "PF",
  "Pacific/Midway": "UM",
  "Pacific/Nauru": "NR",
  "Pacific/Niue": "NU",
  "Pacific/Norfolk": "NF",
  "Pacific/Noumea": "NC",
  "Pacific/Pago_Pago": "AS",
  "Pacific/Palau": "PW",
  "Pacific/Pitcairn": "PN",
  "Pacific/Pohnpei": "FM",
  "Pacific/Ponape": "FM",
  "Pacific/Port_Moresby": "PG",
  "Pacific/Rarotonga": "CK",
  "Pacific/Saipan": "MP",
  "Pacific/Tahiti": "PF",
  "Pacific/Tarawa": "KI",
  "Pacific/Tongatapu": "TO",
  "Pacific/Truk": "FM",
  "Pacific/Wake": "UM",
  "Pacific/Wallis": "WF",
};

export interface ExchangeRateSnapshot {
  rates: Record<string, number>;
  updatedAt: string | null;
  source: string;
}

interface CachedRatesEntry {
  snapshot: ExchangeRateSnapshot;
  fetchedAt: number;
}

let cachedRates: CachedRatesEntry | null = null;
let inFlightRatesPromise: Promise<ExchangeRateSnapshot | null> | null = null;

export function normalizeCountryCode(country?: string | null): string | null {
  if (!country) return null;
  const code = country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (code === "XX" || code === "T1") return null;
  return code in COUNTRY_TO_CURRENCY ? code : null;
}

export function countryToCurrency(countryCode?: string | null): string | null {
  const normalized = normalizeCountryCode(countryCode);
  return normalized ? COUNTRY_TO_CURRENCY[normalized] : null;
}

export function timezoneToCountry(timeZone?: string | null): string | null {
  if (!timeZone) return null;
  const trimmed = timeZone.trim();
  return TIMEZONE_TO_COUNTRY[trimmed] ?? null;
}

export function localeToCountry(locale?: string | null): string | null {
  if (!locale) return null;
  const tags = locale.split(",");
  for (const rawTag of tags) {
    const tag = rawTag.split(";")[0]?.trim();
    if (!tag) continue;

    try {
      const parsed = new Intl.Locale(tag);
      const country = normalizeCountryCode(parsed.region);
      if (country) return country;
    } catch {
      const match = tag.match(/[-_]([A-Za-z]{2})(?:$|[-_])/);
      const country = match ? normalizeCountryCode(match[1]) : null;
      if (country) return country;
    }
  }
  return null;
}

export function resolveCountryFromHints(hints: {
  headerCountry?: string | null;
  timeZone?: string | null;
  locale?: string | null;
  acceptLanguage?: string | null;
}): string | null {
  const fromHeader = normalizeCountryCode(hints.headerCountry);
  if (fromHeader) return fromHeader;

  const fromTimezone = normalizeCountryCode(timezoneToCountry(hints.timeZone));
  if (fromTimezone) return fromTimezone;

  const fromLocale = localeToCountry(hints.locale);
  if (fromLocale) return fromLocale;

  const fromAcceptLang = localeToCountry(hints.acceptLanguage);
  if (fromAcceptLang) return fromAcceptLang;

  return null;
}

function normalizeRatesMap(rawRates: Record<string, unknown>): Record<string, number> {
  const normalized: Record<string, number> = { USD: 1 };
  for (const [key, value] of Object.entries(rawRates)) {
    const code = key.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(code) && typeof value === "number" && Number.isFinite(value) && value > 0) {
      normalized[code] = value;
    }
  }
  return normalized;
}

async function fetchWithTimeout(
  url: string,
  fetchFn: typeof fetch
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetchFn(url, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    } as RequestInit & { next?: { revalidate?: number } });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchPrimaryRates(fetchFn: typeof fetch): Promise<ExchangeRateSnapshot | null> {
  try {
    const res = await fetchWithTimeout("https://open.er-api.com/v6/latest/USD", fetchFn);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, unknown>;
      time_last_update_unix?: number;
    };
    if (data.result !== "success" || !data.rates || typeof data.rates !== "object") {
      return null;
    }
    const rates = normalizeRatesMap(data.rates);
    if (Object.keys(rates).length < 10) return null;

    const updatedAt =
      typeof data.time_last_update_unix === "number" && Number.isFinite(data.time_last_update_unix)
        ? new Date(data.time_last_update_unix * 1000).toISOString()
        : null;

    return {
      rates,
      updatedAt,
      source: "open.er-api.com",
    };
  } catch {
    return null;
  }
}

async function fetchFallbackRates(fetchFn: typeof fetch): Promise<ExchangeRateSnapshot | null> {
  try {
    const res = await fetchWithTimeout(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
      fetchFn
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      date?: string;
      usd?: Record<string, unknown>;
    };
    if (!data.usd || typeof data.usd !== "object") {
      return null;
    }
    const rates = normalizeRatesMap(data.usd);
    if (Object.keys(rates).length < 10) return null;

    const updatedAt =
      typeof data.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
        ? `${data.date}T00:00:00.000Z`
        : null;

    return {
      rates,
      updatedAt,
      source: "currency-api",
    };
  } catch {
    return null;
  }
}

export async function getUsdExchangeRates(
  fetchFn: typeof fetch = fetch,
  options: { bypassCache?: boolean } = {}
): Promise<ExchangeRateSnapshot | null> {
  const now = Date.now();
  if (!options.bypassCache && cachedRates && now - cachedRates.fetchedAt < CACHE_TTL_MS) {
    return cachedRates.snapshot;
  }

  if (!options.bypassCache && inFlightRatesPromise) {
    return inFlightRatesPromise;
  }

  const work = (async (): Promise<ExchangeRateSnapshot | null> => {
    const snapshot =
      (await fetchPrimaryRates(fetchFn)) ??
      (await fetchFallbackRates(fetchFn));

    if (snapshot) {
      cachedRates = { snapshot, fetchedAt: Date.now() };
      return snapshot;
    }

    return cachedRates ? cachedRates.snapshot : null;
  })();

  if (!options.bypassCache) {
    inFlightRatesPromise = work;
  }

  try {
    return await work;
  } finally {
    if (inFlightRatesPromise === work) {
      inFlightRatesPromise = null;
    }
  }
}

const IP_LOOKUP_TIMEOUT_MS = 1500;
const PUBLIC_IP_CACHE_TTL_MS = 15 * 60 * 1000;
const SELF_IP_CACHE_TTL_MS = 3000;
const MAX_IP_CACHE_ENTRIES = 500;

interface CachedIpCountry {
  country: string | null;
  fetchedAt: number;
}

const ipCountryCache = new Map<string, CachedIpCountry>();
const inFlightIpLookups = new Map<string, Promise<string | null>>();

export function isPrivateOrLoopbackIp(ip?: string | null): boolean {
  if (!ip) return true;
  let normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  // Strip IPv6 brackets and optional :port on IPv4
  if (normalized.startsWith("[") && normalized.includes("]")) {
    normalized = normalized.slice(1, normalized.indexOf("]"));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(normalized)) {
    normalized = normalized.replace(/:\d+$/, "");
  }

  // Strip IPv6 zone ID (e.g. fe80::1%en0)
  const zoneIndex = normalized.indexOf("%");
  if (zoneIndex !== -1) {
    normalized = normalized.slice(0, zoneIndex);
  }

  const v4 = normalized.startsWith("::ffff:") ? normalized.slice(7) : normalized;
  if (
    v4 === "127.0.0.1" ||
    v4 === "::1" ||
    v4 === "::" ||
    v4 === "0.0.0.0" ||
    v4 === "localhost" ||
    v4.startsWith("127.") ||
    v4.startsWith("10.") ||
    v4.startsWith("192.168.") ||
    v4.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(v4) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(v4) ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  ) {
    return true;
  }

  return false;
}

async function fetchIpCountryJson(
  url: string,
  fetchFn: typeof fetch
): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), IP_LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetchFn(url, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { country?: unknown };
    return typeof data?.country === "string"
      ? normalizeCountryCode(data.country)
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function lookupCountryByIp(options: {
  clientIp?: string | null;
  allowSelfIpLookup?: boolean;
  fetchFn?: typeof fetch;
}): Promise<string | null> {
  const fetchFn = options.fetchFn ?? fetch;
  const rawIp = options.clientIp?.trim() || null;
  const hasPublicIp = Boolean(rawIp && !isPrivateOrLoopbackIp(rawIp));

  if (!hasPublicIp && !options.allowSelfIpLookup) {
    return null;
  }

  const cacheKey = hasPublicIp ? `ip:${rawIp}` : "self";
  const ttlMs = hasPublicIp ? PUBLIC_IP_CACHE_TTL_MS : SELF_IP_CACHE_TTL_MS;
  const now = Date.now();
  const cached = ipCountryCache.get(cacheKey);
  if (cached && now - cached.fetchedAt < ttlMs) {
    return cached.country;
  }

  const inFlight = inFlightIpLookups.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const work = (async (): Promise<string | null> => {
    const primaryUrl = hasPublicIp
      ? `https://api.country.is/${encodeURIComponent(rawIp as string)}`
      : "https://api.country.is/";
    const fallbackUrl = hasPublicIp
      ? `https://get.geojs.io/v1/ip/country/${encodeURIComponent(rawIp as string)}.json`
      : "https://get.geojs.io/v1/ip/country.json";

    const country =
      (await fetchIpCountryJson(primaryUrl, fetchFn)) ??
      (await fetchIpCountryJson(fallbackUrl, fetchFn));

    if (ipCountryCache.size >= MAX_IP_CACHE_ENTRIES) {
      const oldestKey = ipCountryCache.keys().next().value;
      if (oldestKey) ipCountryCache.delete(oldestKey);
    }
    ipCountryCache.set(cacheKey, { country, fetchedAt: Date.now() });
    return country;
  })();

  inFlightIpLookups.set(cacheKey, work);
  try {
    return await work;
  } finally {
    if (inFlightIpLookups.get(cacheKey) === work) {
      inFlightIpLookups.delete(cacheKey);
    }
  }
}

export function resetExchangeRateCacheForTests(): void {
  cachedRates = null;
  inFlightRatesPromise = null;
  ipCountryCache.clear();
  inFlightIpLookups.clear();
}

export async function getLocalCurrencyEstimate(params: {
  headerCountry?: string | null;
  timeZone?: string | null;
  locale?: string | null;
  acceptLanguage?: string | null;
  countryOverride?: string | null;
  currencyOverride?: string | null;
  usdAmount?: number;
  fetchFn?: typeof fetch;
  bypassCache?: boolean;
}): Promise<CurrencyEstimate> {
  const usdAmount =
    typeof params.usdAmount === "number" && Number.isFinite(params.usdAmount) && params.usdAmount > 0
      ? params.usdAmount
      : PRO_PRICE_USD;

  const override = params.currencyOverride?.trim().toUpperCase();
  const hasValidOverride = Boolean(override && /^[A-Z]{3}$/.test(override));
  const overrideCountry = normalizeCountryCode(params.countryOverride);

  const country = hasValidOverride
    ? overrideCountry
    : (overrideCountry ??
        resolveCountryFromHints({
          headerCountry: params.headerCountry,
          timeZone: params.timeZone,
          locale: params.locale,
          acceptLanguage: params.acceptLanguage,
        }));

  const targetCurrency = hasValidOverride
    ? (override as string)
    : (countryToCurrency(country) ?? "USD");

  if (targetCurrency === "USD") {
    const base = convertUsdToLocal(usdAmount, "USD", 1) ?? {
      convertedAmount: usdAmount,
      formatted: `$${usdAmount}`,
    };
    return {
      currency: "USD",
      country,
      rate: 1,
      usdAmount,
      convertedAmount: base.convertedAmount,
      formatted: base.formatted,
      updatedAt: null,
      source: "base",
    };
  }

  const snapshot = await getUsdExchangeRates(params.fetchFn, {
    bypassCache: params.bypassCache,
  });

  const rate = snapshot?.rates[targetCurrency];
  if (!snapshot || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
    const fallbackUsd = convertUsdToLocal(usdAmount, "USD", 1) ?? {
      convertedAmount: usdAmount,
      formatted: `$${usdAmount}`,
    };
    return {
      currency: "USD",
      country,
      rate: 1,
      usdAmount,
      convertedAmount: fallbackUsd.convertedAmount,
      formatted: fallbackUsd.formatted,
      updatedAt: null,
      source: "fallback-unavailable",
    };
  }

  const converted = convertUsdToLocal(usdAmount, targetCurrency, rate);
  if (!converted) {
    const fallbackUsd = convertUsdToLocal(usdAmount, "USD", 1) ?? {
      convertedAmount: usdAmount,
      formatted: `$${usdAmount}`,
    };
    return {
      currency: "USD",
      country,
      rate: 1,
      usdAmount,
      convertedAmount: fallbackUsd.convertedAmount,
      formatted: fallbackUsd.formatted,
      updatedAt: null,
      source: "fallback-unavailable",
    };
  }

  return {
    currency: targetCurrency,
    country,
    rate,
    usdAmount,
    convertedAmount: converted.convertedAmount,
    formatted: converted.formatted,
    updatedAt: snapshot.updatedAt,
    source: snapshot.source,
  };
}
