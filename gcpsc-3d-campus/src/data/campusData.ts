import type {
  CameraPreset,
  CameraPresetId,
  CampusZoneInfo,
  ReferencePhoto,
  WalkFloor,
} from '../types/campus';
import { floorBaseY, MAIN } from '../scene/constants';

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'front',
    label: { bn: 'সম্মুখ দৃশ্য', en: 'Front View' },
    shortLabel: { bn: 'সামনে', en: 'Front' },
    // Matches Photo 1: full 68.8m campus + framing trees across lush green field, showing brick +X side wall
    position: [-1.0, 5.2, 77.5],
    target: [-13.2, 6.4, 8.0],
    expandedPosition: [-2.5, 7.2, 86.0],
    expandedTarget: [-13.2, 10.4, 8.0],
    showInBar: true,
  },
  {
    id: 'field',
    label: { bn: 'ফুটবল মাঠ', en: 'Football Field' },
    shortLabel: { bn: 'মাঠ', en: 'Field' },
    // Elevated sideline 3/4 view framing the live 6-a-side match with the campus rising behind
    position: [4.5, 11.4, 74.5],
    target: [-13.0, 1.8, 40.5],
    expandedPosition: [4.5, 11.4, 74.5],
    expandedTarget: [-13.0, 1.8, 40.5],
    showInBar: true,
  },
  {
    id: 'tv',
    label: { bn: 'স্কোরবোর্ড ও লাইভ টিভি', en: 'Scoreboard & Live TV' },
    shortLabel: { bn: 'লাইভ টিভি', en: 'Live TV' },
    // Clean close-up framing both the digital LED scoreboard and the 16:9 live match TV board
    position: [-14.8, 2.35, 33.4],
    target: [-15.55, 2.02, 22.15],
    expandedPosition: [-14.8, 2.35, 33.4],
    expandedTarget: [-15.55, 2.02, 22.15],
    showInBar: true,
  },
  {
    id: 'cricket',
    label: { bn: 'ক্রিকেট মাঠ', en: 'Cricket Ground' },
    shortLabel: { bn: 'ক্রিকেট', en: 'Cricket' },
    // 3/4 southwest view framing the live east-side cricket match, pitch, stumps & scoreboard
    position: [29.2, 10.6, 65.2],
    target: [46.5, 1.4, 43.0],
    expandedPosition: [29.2, 10.6, 65.2],
    expandedTarget: [46.5, 1.4, 43.0],
    showInBar: true,
  },
  {
    id: 'gate',
    label: { bn: 'মূল গেট ও স্কুল বাস', en: 'Main Gate & Buses' },
    shortLabel: { bn: 'গেট ও বাস', en: 'Gate & Bus' },
    // Wide 3/4 view framing parked Bus 01, the live shuttle bus, motorized GPCPSC gate, students & SE bus bay
    position: [9.5, 8.8, 134.0],
    target: [31.5, 2.2, 100.5],
    expandedPosition: [9.5, 8.8, 134.0],
    expandedTarget: [31.5, 2.2, 100.5],
    showInBar: true,
  },
  {
    id: 'archway',
    label: { bn: 'মূল প্রবেশপথ', en: 'Main Entrance' },
    shortLabel: { bn: 'প্রবেশপথ', en: 'Entrance' },
    // Matches Photo 3: centered on archway, skybridge, raised nameplate & marigold flowerbeds
    position: [3.2, 2.85, 41.8],
    target: [4.2, 5.2, 8.0],
    expandedPosition: [3.2, 4.4, 51.5],
    expandedTarget: [4.2, 8.8, 8.0],
    showInBar: true,
  },
  {
    id: 'courtyard',
    label: { bn: 'ভিতরের আঙিনা', en: 'Inner Courtyard' },
    shortLabel: { bn: 'আঙিনা', en: 'Courtyard' },
    position: [0.0, 3.2, 3.8],
    target: [0.0, 5.4, -19.5],
    expandedPosition: [0.0, 4.2, 4.8],
    expandedTarget: [0.0, 7.8, -19.5],
    showInBar: true,
  },
  {
    id: 'brick',
    label: { bn: 'কলেজ বিল্ডিং', en: 'College Building' },
    shortLabel: { bn: 'কলেজ বিল্ডিং', en: 'College' },
    position: [-23.5, 4.8, 43.5],
    target: [-35.2, 6.0, 12.0],
    expandedPosition: [-21.5, 8.2, 52.5],
    expandedTarget: [-35.2, 10.8, 12.0],
    showInBar: true,
  },
  {
    id: 'stairs',
    label: { bn: 'সিঁড়ি ও বারান্দা', en: 'Stairwell' },
    shortLabel: { bn: 'সিঁড়ি', en: 'Stairs' },
    position: [-2.0, 5.8, 25.0],
    target: [9.5, 6.4, 8.8],
    showInBar: true,
  },
  {
    id: 'skybridge',
    label: { bn: 'আকাশ-সেতু', en: 'Skybridge' },
    shortLabel: { bn: 'স্কাইব্রিজ', en: 'Skybridge' },
    position: [-5.8, floorBaseY(2) + 1.72, MAIN.bridgeFrontZ - 2.6],
    target: [6.2, floorBaseY(2) + 1.52, MAIN.bridgeFrontZ - 1.0],
    showInBar: true,
  },
  {
    id: 'classroom',
    label: { bn: 'শ্রেণিকক্ষ', en: 'Classroom' },
    shortLabel: { bn: 'ক্লাসরুম', en: 'Classroom' },
    // Inside furnished showcase classroom on Right Wing Ground Floor
    position: [11.4, floorBaseY(0) + 1.75, -1.5],
    target: [16.2, floorBaseY(0) + 1.55, -8.8],
    showInBar: true,
  },
  {
    id: 'aerial',
    label: { bn: 'উপর থেকে দৃশ্য', en: 'Aerial View' },
    shortLabel: { bn: 'উপর থেকে', en: 'Aerial' },
    position: [42.0, 46.0, 68.0],
    target: [-12.0, 4.0, -4.0],
    expandedPosition: [46.0, 54.0, 76.0],
    expandedTarget: [-12.0, 7.5, -4.0],
    showInBar: true,
  },
  {
    id: 'rear',
    label: { bn: 'পেছনের অংশ', en: 'Rear Campus' },
    shortLabel: { bn: 'পেছনে', en: 'Rear' },
    position: [18.0, 12.5, -62.0],
    target: [-12.0, 6.0, -10.0],
    expandedPosition: [22.0, 16.5, -70.0],
    expandedTarget: [-12.0, 9.5, -10.0],
    showInBar: true,
  },
  {
    id: 'elevation',
    label: { bn: 'সোজা সম্মুখ', en: 'Front Elevation' },
    shortLabel: { bn: 'সোজা ভিউ', en: 'Elevation' },
    // Matches Photo 2 straight-on panoramic elevation
    position: [-13.2, 7.2, 82.0],
    target: [-13.2, 10.2, 8.0],
    showInBar: false,
  },
];

export const PRESET_MAP: Record<CameraPresetId, CameraPreset> = CAMERA_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<CameraPresetId, CameraPreset>,
);

export const AUTO_TOUR_ORDER: CameraPresetId[] = [
  'front',
  'archway',
  'courtyard',
  'skybridge',
  'brick',
  'classroom',
  'aerial',
  'rear',
];

export const CAMPUS_ZONES: Record<string, CampusZoneInfo> = {
  brick: {
    id: 'brick',
    title: { bn: 'কলেজ বিল্ডিং', en: 'College Building' },
    meta: { bn: 'পশ্চিম অংশ · ৬ তলা · লিফট ও সিঁড়িসহ', en: 'West Wing · 6 Stories · Lift & Stairs' },
    description: {
      bn: 'খোলা লাল ইটে নির্মিত ৬-তলা কলেজ বিল্ডিং। "হাঁটুন" মোডে নিচতলার কাঁচের দরজার সামনে গেলে দরজা নিজেই খুলে যাবে—ভিতরে রিসেপশন, শ্রেণিকক্ষ, সিঁড়ি ও ছাদ পর্যন্ত চালু লিফট রয়েছে।',
      en: 'Six-story College Building with exposed terracotta brick. In Walk mode, approach the glass entrance to open the automatic sliding doors and explore the reception, lecture rooms, interior staircase, and working lift to every floor and the roof.',
    },
    presetId: 'brick',
  },
  main_right: {
    id: 'main_right',
    title: { bn: 'মূল ভবন (পূর্ব শাখা)', en: 'Main Building — East Wing' },
    meta: { bn: '৫ তলা · নামফলক, প্রশাসন ও শ্রেণিকক্ষ', en: '5 Stories · Nameplate & Admin' },
    description: {
      bn: '৫-তলা প্রশস্ত ধূসর-সাদা দেয়ালের উপরের অংশে প্রতিষ্ঠানের উঁচু সাদা নামফলক, নিচতলায় কাঁচঘেরা অফিস এবং প্রতি তলায় দ্বি-স্তম্ভযুক্ত বারান্দা ও সিঁড়ি রয়েছে।',
      en: 'Five-story east wing bearing crisp white raised institutional lettering above the glazed administrative office strip, flanked by twin-column verandas and open stairs.',
    },
    presetId: 'archway',
  },
  main_left: {
    id: 'main_left',
    title: { bn: 'মূল ভবন (মধ্য-পশ্চিম শাখা)', en: 'Main Building — West Wing' },
    meta: { bn: '৫ তলা · শ্রেণিকক্ষ ও ল্যাব', en: '5 Stories · Classrooms & Labs' },
    description: {
      bn: 'চারটি উঁচু জানালাযুক্ত সাদা নিচতলা, উপরে ৩-তলা সম্প্রসারিত অংশ, বাম প্রান্তে উল্লম্ব বারান্দা স্লট এবং ৬-তলা লাল ইটের কলেজ বিল্ডিংয়ের সাথে সংযোগ করিডোর।',
      en: 'Five-story west wing linking the central quadrangle to the 6-story College Building, with a bright two-story base, three cool-grey upper stories, and stacked corner loggias.',
    },
    presetId: 'front',
  },
  skybridge: {
    id: 'skybridge',
    title: { bn: 'দ্বিস্তর কেন্দ্রীয় আকাশ-সেতু', en: 'Two-Tier Central Skybridge' },
    meta: { bn: '৩য় ও ৪র্থ তলার সংযোগ করিডোর', en: '3rd & 4th Floor Connector' },
    description: {
      bn: 'প্রশস্ত প্রধান প্রবেশ তোরণের উপরে টেরাকোটা ইটের ব্যান্ড ও টানা কাঁচের জানালাযুক্ত দ্বিস্তর সংযোগ সেতু, যা পূর্ব ও পশ্চিম শাখাকে যুক্ত করেছে।',
      en: 'Two-story elevated glass corridor banded in warm terracotta brick, spanning the third and fourth levels directly above the double-height courtyard portal.',
    },
    presetId: 'skybridge',
  },
  courtyard: {
    id: 'courtyard',
    title: { bn: 'ভিতরের খোলা আঙিনা', en: 'Central Quadrangle Courtyard' },
    meta: { bn: 'চারপাশে টানা বারান্দা', en: 'Wrap-Around Corridors' },
    description: {
      bn: 'চারদিক ঘেরা প্রশস্ত ও আলো-বাতাসপূর্ণ খোলা আঙিনা। প্রতি তলায় রেলিংঘেরা বারান্দা দিয়ে সকল শ্রেণিকক্ষে যাতায়াত করা যায়।',
      en: 'Open-to-sky paved inner courtyard ringed by ventilated multi-story corridors with cream tubular railings leading to every classroom.',
    },
    presetId: 'courtyard',
  },
  stairs: {
    id: 'stairs',
    title: { bn: 'মূল সিঁড়ি ও চলাচল পথ', en: 'Walkable Stairwells' },
    meta: { bn: 'নিচতলা থেকে ছাদ · ৪টি সিঁড়ি', en: 'Ground to Roof · 4 Staircases' },
    description: {
      bn: 'সামনের পূর্ব পাশে ৫-তলা পর্যন্ত খোলা সিঁড়ি, পেছনের দুই কোণায় মূল ছাদ পর্যন্ত সিঁড়ি এবং ছাদ থেকে ৬-তলা কলেজ বিল্ডিংয়ের ছাদে ওঠার সংযোগ সিঁড়ি রয়েছে। "হাঁটুন" মোডে পায়ে হেঁটেই উপরে উঠুন।',
      en: 'Open front-east dog-leg stairs rise to the 5th floor, twin rear stairwells ascend all the way to the 5-story rooftop, and a rear connector stair climbs onto the 6-story College Building roof. Switch to Walk mode to climb every flight on foot.',
    },
    presetId: 'stairs',
  },
  field: {
    id: 'field',
    title: { bn: 'সবুজ খেলার মাঠ', en: 'Campus Playground' },
    meta: { bn: 'প্রাত্যহিক সমাবেশ ও খেলাধুলা', en: 'Assembly & Sports Field' },
    description: {
      bn: 'GPCPSC ক্যাম্পাসের সামনে বিশাল সবুজ ঘাসের মাঠ। এখানে শিক্ষার্থীরা নিয়মিত ফুটবল খেলে, পাশে রয়েছে ডিজিটাল স্কোরবোর্ড ও লাইভ ম্যাচ টিভি বোর্ড, এবং পূর্ব পাশের খোলা মাঠে ক্রিকেট খেলা চলে।',
      en: 'Expansive mowed green lawn fronting the GPCPSC academic blocks, featuring live student football with a digital scoreboard and live match TV screen, plus cricket on the open east lawn.',
    },
    presetId: 'field',
  },
  boards: {
    id: 'boards',
    title: { bn: 'ডিজিটাল স্কোরবোর্ড ও লাইভ টিভি', en: 'Scoreboard & Live TV Board' },
    meta: { bn: 'GPCPSC · রিয়েল-টাইম ম্যাচ সম্প্রচার', en: 'GPCPSC · Live Field Broadcast' },
    description: {
      bn: 'মাঠের উত্তর প্রান্তে পাশাপাশি দুটি ডিজিটাল বোর্ড—বাম পাশে লাল ও নীল দলের লাইভ স্কোরবোর্ড এবং ডান পাশে বড় টিভি স্ক্রিন, যেখানে মাঠের চলমান ফুটবল খেলা সরাসরি দেখানো হচ্ছে।',
      en: 'Twin sideline digital displays on the north touchline: the live Red vs. Blue LED scoreboard on the left and a wide 16:9 broadcast TV screen on the right showing the exact live football match.',
    },
    presetId: 'tv',
  },
  cricket: {
    id: 'cricket',
    title: { bn: 'পূর্ব পাশের ক্রিকেট মাঠ', en: 'East Cricket Ground' },
    meta: { bn: 'GPCPSC · ওভাল পিচ ও স্কোরবোর্ড', en: 'GPCPSC · Oval Pitch & Scoreboard' },
    description: {
      bn: 'ফুটবল মাঠের পূর্ব দিকের খোলা সবুজ অংশে সাজানো ক্রিকেট মাঠ। পিচ, স্ট্যাম্প, ব্যাটসম্যান, বোলার, উইকেটকিপার, আম্পায়ার, ফিল্ডার ও আলাদা ক্রিকেট স্কোরবোর্ডসহ এখানে সরাসরি খেলা চলছে।',
      en: 'Open green lawn east of the main football pitch hosting a live student cricket match complete with a rolled clay pitch, creases, stumps with flying bails, umpire signals, fielders, and a sideline scoreboard.',
    },
    presetId: 'cricket',
  },
  gate: {
    id: 'gate',
    title: { bn: 'মূল গেট ও স্কুল বাস', en: 'Main Gate & School Buses' },
    meta: { bn: 'GPCPSC · অটো গেট ও বাস পার্কিং', en: 'GPCPSC · Auto Gate & Bus Bay' },
    description: {
      bn: 'GPCPSC ক্যাম্পাসের প্রধান প্রবেশ গেট। স্কুল বাস, শিক্ষার্থী কিংবা "হাঁটুন" মোডে আপনি কাছে এলেই গেটের দুই পাল্লা নিজ থেকেই ভিতরের দিকে খুলে যায়। বাইরে ড্রপ-অফ বাস, ভিতরে পার্কিং বে ও নিয়মিত চলাচলকারী শাটল বাস রয়েছে।',
      en: 'Motorized GPCPSC main campus entrance gate whose twin iron leaves automatically swing inward as school buses, students, or visitors in Walk mode approach, paired with a curbside drop-off bus, live shuttle, and paved parking bay.',
    },
    presetId: 'gate',
  },
};

export const WALK_FLOORS: WalkFloor[] = [
  {
    index: 0,
    label: { bn: 'মাঠ / নিচতলা', en: 'Ground' },
    maxClassic: true,
    spawn: [2.6, 18.8],
    lookAt: [5.4, 3.2, 8.2],
  },
  {
    index: 101,
    label: { bn: 'কলেজ গেট', en: 'College Entry' },
    maxClassic: false,
    spawn: [-27.33, 18.2],
    lookAt: [-27.33, 2.2, 10.0],
  },
  {
    index: 102,
    label: { bn: 'মূল গেট', en: 'Main Gate' },
    maxClassic: true,
    spawn: [26.3, 112.8],
    lookAt: [29.5, 2.5, 102.0],
  },
  {
    index: 1,
    label: { bn: '২য় তলা', en: '2nd Floor' },
    maxClassic: true,
    spawn: [8.6, 5.2],
    lookAt: [9.4, floorBaseY(1) + 1.5, 9.6],
  },
  {
    index: 2,
    label: { bn: '৩য় তলা', en: '3rd Floor' },
    maxClassic: true,
    spawn: [0.0, MAIN.bridgeFrontZ - 2.2],
    lookAt: [0, floorBaseY(2) + 1.6, 18],
  },
  {
    index: 3,
    label: { bn: '৪র্থ তলা', en: '4th Floor' },
    maxClassic: false,
    spawn: [0.0, MAIN.bridgeFrontZ - 2.2],
    lookAt: [0, floorBaseY(3) + 1.6, -16],
  },
  {
    index: 4,
    label: { bn: '৫ম তলা', en: '5th Floor' },
    maxClassic: false,
    spawn: [8.6, 5.2],
    lookAt: [-16, floorBaseY(4) + 1.4, 14],
  },
  {
    index: 99,
    label: { bn: 'ছাদ (মূল)', en: 'Main Roof' },
    maxClassic: true,
    spawn: [15.5, -10.0],
    lookAt: [-16, 14, 18],
  },
  {
    index: 100,
    label: { bn: 'ছাদ (কলেজ)', en: 'College Roof' },
    maxClassic: false,
    spawn: [-34.0, 4.0],
    lookAt: [0, 14, 22],
  },
];

export const REFERENCE_PHOTOS: ReferencePhoto[] = [
  {
    id: 'photo_2',
    src: '/assets/aistudio/image_99ed4cf2.png',
    title: { bn: 'নিশ্চিতকৃত ৬-তলা ভবন', en: 'Confirmed 6-Story View' },
    caption: { bn: '৬-তলা কলেজ বিল্ডিং ও ৫-তলা মূল ভবন', en: '6-Story College & 5-Story Main' },
    edition: 'expanded',
    presetId: 'elevation',
    timeOfDay: 'morning',
  },
  {
    id: 'photo_1',
    src: '/assets/aistudio/image_5585858a.png',
    title: { bn: 'সম্মুখ মাঠ থেকে কোণ', en: 'Front Field Angle' },
    caption: { bn: 'ক্যাম্পাস ও সবুজ মাঠের কোণ', en: 'Wide angle across the lawn' },
    edition: 'expanded',
    presetId: 'front',
    timeOfDay: 'day',
  },
  {
    id: 'photo_3',
    src: '/assets/aistudio/image_162ef6dd.png',
    title: { bn: 'প্রধান প্রবেশপথ ও আঙিনা', en: 'Entrance & Courtyard' },
    caption: { bn: 'স্কাইব্রিজ ও নামফলকের কাছের কোণ', en: 'Close-up of portal & skybridge' },
    edition: 'expanded',
    presetId: 'archway',
    timeOfDay: 'day',
  },
];
