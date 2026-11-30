export type CutsceneMood = 'parchment' | 'morning' | 'village' | 'mystic' | 'sunset' | 'fireworks';

export interface CutsceneChoice {
  label: string;
  replySpeaker: string;
  replyFace: string;
  replyText: string;
  memoryNote?: string;
}

export interface CutsceneStep {
  speaker: string;
  role?: string;
  face?: string;
  text: string;
  choices?: CutsceneChoice[];
}

export interface StoryCutsceneDef {
  id: string;
  chapter: number; // 0 = Prolog, 1..5 = Chapters
  title: string;
  subtitle: string;
  mood: CutsceneMood;
  steps: CutsceneStep[];
}

export interface VillageLightDef {
  id: 'farm' | 'nature' | 'fire' | 'sea';
  icon: string;
  name: string;
  chapter: number;
  desc: string;
}

export const VILLAGE_LIGHTS: VillageLightDef[] = [
  { id: 'farm', icon: '🌱', name: 'Cahaya Kebun', chapter: 2, desc: 'Menyala saat jantung desa & Balai Desa kembali hangat.' },
  { id: 'nature', icon: '🌲', name: 'Cahaya Alam', chapter: 3, desc: 'Berkah Hutan Onsen, Dewi Panen, & para Kurcaci Kebun.' },
  { id: 'fire', icon: '🔥', name: 'Cahaya Api Gua', chapter: 3, desc: 'Kristal Lentera Purba dari kedalaman Gua Tambang.' },
  { id: 'sea', icon: '⛵', name: 'Cahaya Laut', chapter: 4, desc: 'Surat terakhir Kakek di kaki Mercusuar Pulau Kenangan.' },
];

export interface StoryChapterMeta {
  chapter: number;
  cutsceneId: string;
  icon: string;
  title: string;
  subtitle: string;
  summary: string;
  rewardText: string;
}

export const STORY_CHAPTERS: StoryChapterMeta[] = [
  {
    chapter: 1,
    cutsceneId: 'story_ch1',
    icon: '🌱',
    title: 'Bab 1: Akar Pertama di Kebun Senja',
    subtitle: 'Menghidupkan kembali warisan Kakek',
    summary: 'Kenali warga desa, petik panen pertamamu, dan kirim hasil kebun melalui Kotak Kirim.',
    rewardText: '🍓 Power Berry Warisan (+15 Max⚡), 3× Benih Stroberi, & 150g',
  },
  {
    chapter: 2,
    cutsceneId: 'story_ch2',
    icon: '🏛️',
    title: 'Bab 2: Menghangatkan Jantung Desa',
    subtitle: 'Menyatukan warga & memulihkan Balai Desa',
    summary: 'Tuntaskan minimal 1 Bundel Balai Desa, jalin keakraban (≥2❤️) dengan 2 warga atau Kurcaci, dan pelihara ternak/kuda.',
    rewardText: '✨ Cahaya Kebun menyala, 400g, & 3× Pupuk Subur',
  },
  {
    chapter: 3,
    cutsceneId: 'story_ch3',
    icon: '🌲',
    title: 'Bab 3: Bisikan Hutan & Penjaga Api Gua',
    subtitle: 'Menemukan Kristal Lentera yang hilang',
    summary: 'Kunjungi Hutan Rahasia & Onsen, tembus Gua Tambang hingga Lantai 5+, dan temukan 💎 Kristal Lentera Purba.',
    rewardText: '✨ Cahaya Alam & Cahaya Api menyala, 🍓 Power Berry (+15 Max⚡), & 2× Batang Emas',
  },
  {
    chapter: 4,
    cutsceneId: 'story_ch4',
    icon: '⛵',
    title: 'Bab 4: Pelayaran ke Pulau Kenangan',
    subtitle: 'Membuka surat terakhir Kakek di Mercusuar',
    summary: 'Perbaiki Perahu di Pantai Selatan, berlayar ke Pulau Kenangan, dan sambangi Mercusuar Sunset.',
    rewardText: '✨ Cahaya Laut menyala, Kunci Puncak Mercusuar, & 500g',
  },
  {
    chapter: 5,
    cutsceneId: 'story_ch5',
    icon: '🎆',
    title: 'Bab 5: Malam Lentera & Kehidupan Baru',
    subtitle: 'Menyalakan kembali Mercusuar Our Village',
    summary: 'Pasang Kristal Lentera di puncak Mercusuar Pulau Kenangan (atau dari tombol Finale) bersama seluruh warga desa!',
    rewardText: '🏆 Patung Lentera Kakek, 1000g, Rapor Desa, & Mode Epilog Abadi',
  },
];

export const STORY_CUTSCENES: Record<string, StoryCutsceneDef> = {
  story_prolog: {
    id: 'story_prolog',
    chapter: 0,
    title: 'Prolog: Surat Wasiat Kakek',
    subtitle: 'Hari Pertama di Our Village',
    mood: 'parchment',
    steps: [
      {
        speaker: 'Surat Kakek',
        role: 'Amplop Tua Beraroma Teh Melati',
        face: 'assets/items/grandpa_letter.png',
        text: '“Untuk cucuku tersayang… kalau kau membuka surat ini, artinya angin kota sudah terlalu bising bagimu. Pulanglah ke Kebun Senja di Our Village — rumah kecil tempat dulu kau tertawa mengejar kupu-kupu bersama Kakek.”',
      },
      {
        speaker: 'Surat Kakek',
        role: 'Pesan Terakhir',
        face: 'assets/items/grandpa_letter.png',
        text: '“Sejak Kakek menua, kebun jadi sunyi dan api Mercusuar Pulau Kenangan ikut padam. Kakek titipkan kucing kecil Miko dan empat harapan desa kepadamu… rawatlah dengan hati, sendiri maupun bersama orang terkasih.”',
      },
      {
        speaker: 'Tuan Arga',
        role: 'Kepala Desa Our Village',
        face: 'assets/chars/Inspector_face.png',
        text: 'Selamat datang pulang! Saya Arga, Kepala Desa di sini. Sudah lama sekali lampu di teras pondok Kakek tak menyala. Melihat kalian di sini membuat seluruh Alun-Alun ikut hangat lagi!',
      },
      {
        speaker: 'Bu Siti',
        role: 'Juru Masak Desa',
        face: 'assets/chars/OldWoman_face.png',
        text: 'Aduh, syukurlah kalian sampai dengan selamat! Jangan terburu-buru ya nak — di dalam rumah ada TV untuk melihat ramalan cuaca besok, dan di timur desa ada Pondok Kurcaci sahabat lama Kakek. Kalian siap memulai hidup baru di sini?',
        choices: [
          {
            label: '🌱 “Kami berjanji membuat kebun Kakek mekar lagi!”',
            replySpeaker: 'Bu Siti',
            replyFace: 'assets/chars/OldWoman_face.png',
            replyText: 'Ah, kata-kata itu persis sekali seperti Kakek waktu muda dulu! Kucing Miko juga langsung mengibas-ngibaskan ekornya tuh 💕',
            memoryNote: 'Berjanji menghidupkan kembali Kebun Kakek',
          },
          {
            label: '💕 “Kami ingin membangun rumah yang hangat bersama.”',
            replySpeaker: 'Tuan Arga',
            replyFace: 'assets/chars/Inspector_face.png',
            replyText: 'Itulah rahasia Our Village: kebun yang subur lahir dari hati yang tenang dan saling menjaga. Kami semua siap membantu kalian!',
            memoryNote: 'Memulai rumah tangga hangat di Our Village',
          },
          {
            label: '✨ “Ceritakan soal Mercusuar Pulau Kenangan!”',
            replySpeaker: 'Tuan Arga',
            replyFace: 'assets/chars/Inspector_face.png',
            replyText: 'Haha, semangat petualang sekali! Mulailah dari menyapa warga, menanam benih pertama, dan ikuti jejak catatan Kakek di Jurnal 📖 Kisah Desa!',
            memoryNote: 'Bertekad menyalakan kembali Mercusuar Kenangan',
          },
        ],
      },
    ],
  },

  story_ch1: {
    id: 'story_ch1',
    chapter: 1,
    title: 'Bab 1: Akar Pertama di Kebun Senja',
    subtitle: 'Catatan Harian Kakek #1',
    mood: 'morning',
    steps: [
      {
        speaker: 'Pak Budi',
        role: 'Pemilik Toko Benih — Sahabat Lama Kakek',
        face: 'assets/chars/OldMan_face.png',
        text: 'Pagi! Aku baru lihat hasil panen pertama kalian masuk Kotak Kirim — aromanya segar sekali! Ini mengingatkanku pada pagi musim semi dua puluh tahun lalu bersama Kakekmu.',
      },
      {
        speaker: 'Pak Budi',
        role: 'Menyerahkan Kotak Kayu Kecil',
        face: 'assets/chars/OldMan_face.png',
        text: 'Dulu Kakek menitipkan ini padaku: Catatan Harian pertamanya, 3 Benih Stroberi, dan sebutir buah merah langka bernama 🍓 Power Berry! Katanya, siapa pun yang memakannya akan punya tenaga petani sejati selamanya.',
      },
      {
        speaker: 'Catatan Kakek #1',
        role: 'Tinta Pudar di Kertas Hangat',
        face: 'assets/items/grandpa_letter.png',
        text: '“Empat cahaya menjaga Our Village: Cahaya Kebun di Balai Desa, Cahaya Alam di Hutan Onsen, Cahaya Api di dasar Gua, dan Cahaya Laut di Pulau Kenangan. Saat keempatnya menyatu, Mercusuar akan bersinar lagi.”',
        choices: [
          {
            label: '🍓 “Terima kasih Pak Budi! Ayo kita pulihkan Balai Desa!”',
            replySpeaker: 'Pak Budi',
            replyFace: 'assets/chars/OldMan_face.png',
            replyText: 'Mantap! Jangan lupa juga mampir ke Pondok Kurcaci di tenggara desa — mereka kangen sekali punya teman baru!',
          },
          {
            label: '🏡 “Desa ini mulai terasa seperti rumah sendiri.”',
            replySpeaker: 'Bu Siti',
            replyFace: 'assets/chars/OldWoman_face.png',
            replyText: 'Memang rumah kalian, nak! Kalau lelah bertani, jangan paksakan diri ya — berendam di Onsen atau makan masakan hangat selalu ampuh 💕',
          },
        ],
      },
    ],
  },

  story_ch2: {
    id: 'story_ch2',
    chapter: 2,
    title: 'Bab 2: Menghangatkan Jantung Desa',
    subtitle: 'Cahaya Pertama — Cahaya Kebun Menyala!',
    mood: 'village',
    steps: [
      {
        speaker: 'Teh Mei',
        role: 'Pecinta Bunga & Teh',
        face: 'assets/chars/EggGirl_face.png',
        text: 'Wahhh! Lihat Alun-Alun hari ini! Sejak Balai Desa mulai hidup lagi dan ternak di kebun kalian ceria, kupu-kupu & warga jadi makin sering berkumpul di sini 🌸',
      },
      {
        speaker: 'Rino',
        role: 'Sahabat Kucing Miko',
        face: 'assets/chars/Child_face.png',
        text: 'Kak! Tadi waktu aku main dekat sumur, ada cahaya hijau lembut memancar dari Balai Desa ke arah kebun kakak! Kata Tuan Arga itu 🌱 Cahaya Kebun!',
      },
      {
        speaker: 'Tuan Arga',
        role: 'Kepala Desa',
        face: 'assets/chars/Inspector_face.png',
        text: 'Benar sekali. Dulu desa kita hampir kehilangan semangat karena makin sepi. Tapi berkat kerja keras kalian, satu dari empat Cahaya Kakek sudah menyala! Berikutnya, Kang Joko bilang ada petunjuk di Hutan Onsen dan Gua Tambang.',
        choices: [
          {
            label: '🌲 “Ayo kita jelajahi Hutan Onsen & Gua Tambang!”',
            replySpeaker: 'Rino',
            replyFace: 'assets/chars/Child_face.png',
            replyText: 'Yeay! Hati-hati di dalam Gua ya kak! Bawa pedang & bekal, katanya di lantai dalam ada Kristal Lentera yang berkilau!',
          },
          {
            label: '🧚 “Para Kurcaci & warga juga ikut berjasa!”',
            replySpeaker: 'Teh Mei',
            replyFace: 'assets/chars/EggGirl_face.png',
            replyText: 'Hehe, memang hangat banget kalau seluruh desa saling bantu! Ini 400g & 3 Pupuk Subur hadiah terima kasih dari kami semua 🌸',
          },
        ],
      },
    ],
  },

  story_ch3: {
    id: 'story_ch3',
    chapter: 3,
    title: 'Bab 3: Bisikan Hutan & Penjaga Api Gua',
    subtitle: 'Cahaya Alam & Cahaya Api Menyala!',
    mood: 'mystic',
    steps: [
      {
        speaker: 'Dewi Panen',
        role: 'Penjaga Mata Air & Hutan Rahasia',
        face: 'assets/chars/Spirit_face.png',
        text: 'Ta-daaa~! Sudah lama sekali ada manusia berhati tulus datang ke Hutan Onsen dan bersahabat dengan para Kurcaci! Kakekmu dulu sering melempar hasil panen terbaik ke kolamku sambil bercerita tentang impiannya.',
      },
      {
        speaker: 'Kang Joko',
        role: 'Tukang Kayu & Pandai Besi',
        face: 'assets/chars/OldMan3_face.png',
        text: 'Luar biasa! Kalian bukan cuma membuka Hutan Rahasia, tapi juga menaklukkan kedalaman Gua Tambang dan menemukan 💎 Kristal Lentera Purba! Cahaya Alam 🌲 dan Cahaya Api 🔥 kini menyala bersamaan!',
      },
      {
        speaker: 'Dewi Panen',
        role: 'Memberikan Berkah Power Berry',
        face: 'assets/chars/Spirit_face.png',
        text: 'Terimalah 🍓 Power Berry berkah alam dan 2 Batang Emas dari Kang Joko! Sekarang tinggal satu cahaya terakhir di seberang lautan — perbaikilah Perahu Tua di Pantai Selatan dan berlayarlah ke Pulau Kenangan!',
        choices: [
          {
            label: '⛵ “Saatnya memperbaiki Perahu & berlayar ke Pulau Kenangan!”',
            replySpeaker: 'Kang Joko',
            replyFace: 'assets/chars/OldMan3_face.png',
            replyText: 'Hahaha, mantap! Kalau kayu keras dan bahan perahu siap, aku sudah siapkan palu terbaikku di dermaga Pantai Selatan!',
          },
          {
            label: '✨ “Terima kasih Dewi Panen & Kang Joko!”',
            replySpeaker: 'Dewi Panen',
            replyFace: 'assets/chars/Spirit_face.png',
            replyText: 'Jangan lupa sering-sering berendam di Onsen dan lempar telur ke air panas untuk rahasia Telur Rebus Onsen ya~ ✨',
          },
        ],
      },
    ],
  },

  story_ch4: {
    id: 'story_ch4',
    chapter: 4,
    title: 'Bab 4: Pelayaran ke Pulau Kenangan',
    subtitle: 'Surat Terakhir Kakek di Kaki Mercusuar',
    mood: 'sunset',
    steps: [
      {
        speaker: 'Kotak Kayu Mercusuar',
        role: 'Ditemukan di Dek Sunset Pulau Kenangan',
        face: 'assets/items/grandpa_letter.png',
        text: 'Di bawah langit jingga Pulau Kenangan, kau membuka kotak kayu berukir inisial Kakek & Nenek. Di dalamnya tersimpan Kunci Puncak Mercusuar dan sepucuk surat yang masih rapi terlipat…',
      },
      {
        speaker: 'Surat Terakhir Kakek',
        role: 'Kenangan di Tepi Laut',
        face: 'assets/items/grandpa_letter.png',
        text: '“Cucuku, dulu Kakek membangun Mercusuar ini bukan hanya untuk kapal nelayan, melainkan untuk Nenek — supaya setiap kali kami lelah, kami tahu selalu ada cahaya hangat yang menuntun pulang.”',
      },
      {
        speaker: 'Surat Terakhir Kakek',
        role: 'Warisan Cahaya',
        face: 'assets/items/grandpa_letter.png',
        text: '“Sekarang kebun sudah mekar, warga kembali tersenyum, dan Kristal Lentera ada di tanganmu. Naiklah ke puncak Mercusuar dan nyalakan lagi api harapan Our Village. Kakek bangga sekali padamu.”',
        choices: [
          {
            label: '🌅 “Cahaya Laut menyala! Ayo undang seluruh desa ke Mercusuar!”',
            replySpeaker: 'Tuan Arga',
            replyFace: 'assets/chars/Inspector_face.png',
            replyText: 'Seluruh warga sudah menunggu dengan lentera di tangan! Kapan pun kalian siap, sentuh Mercusuar Pulau Kenangan untuk Malam Lentera Akbar! 🎆',
          },
          {
            label: '💕 “Terima kasih Kakek… kami akan menjaga cahaya ini selamanya.”',
            replySpeaker: 'Bu Siti',
            replyFace: 'assets/chars/OldWoman_face.png',
            replyText: 'Nenek yakin Kakek sedang tersenyum dari langit senja sana. Mari kita rayakan Malam Lentera bersama seluruh desa! 🏮',
          },
        ],
      },
    ],
  },

  story_ch5: {
    id: 'story_ch5',
    chapter: 5,
    title: 'Bab 5: Malam Menyala Mercusuar Kenangan',
    subtitle: 'Epilog — Awal Kehidupan Keemasan Our Village',
    mood: 'fireworks',
    steps: [
      {
        speaker: 'Narator Desa',
        role: 'Puncak Mercusuar Pulau Kenangan',
        face: 'assets/items/lantern_crystal.png',
        text: 'Saat 💎 Kristal Lentera Purba dipasang di puncak menara, cahaya keemasan langsung memancar membelah langit malam — memantul di atas ombak Pantai Selatan hingga ke seluruh Alun-Alun Our Village! 🎆✨',
      },
      {
        speaker: 'Pak Budi & Bu Siti',
        role: 'Bersorak di Dermaga Pulau',
        face: 'assets/chars/OldMan_face.png',
        text: '“Lihat itu!! Mercusuarnya menyala lagi!!” Kembang api bermekaran di angkasa sementara Rino, Teh Mei, Kang Joko, dan para Kurcaci Kebun melepaskan puluhan lampion harapan ke langit malam!',
      },
      {
        speaker: 'Tuan Arga',
        role: 'Kepala Desa Our Village',
        face: 'assets/chars/Inspector_face.png',
        text: 'Atas nama seluruh warga, terimalah 🏆 Patung Lentera Kakek dan hadiah kehormatan 1.000g! Kisah warisan Kakek telah tuntas — namun kehidupan indah kalian di Our Village baru saja dimulai!',
      },
      {
        speaker: 'Dewi Panen',
        role: 'Berkah Abadi Desa',
        face: 'assets/chars/Spirit_face.png',
        text: 'Selamat! Mode Epilog telah terbuka — teruslah bertani, membesarkan ternak juara, mengumpulkan 10 Power Berry, mengejar Rapor Desa 100%, dan menikmati hari-hari hangat bersama orang tersayang selamanya! 🌾💕',
        choices: [
          {
            label: '🎆 “Terima kasih semuanya! Ayo teruskan petualangan kita!”',
            replySpeaker: 'Seluruh Warga Desa',
            replyFace: 'assets/chars/EggGirl_face.png',
            replyText: 'Hidup Our Village!! Semoga kebun kita selalu subur dan penuh tawa sepanjang musim! 🌸🏮✨',
          },
        ],
      },
    ],
  },
};

export interface PowerBerryDef {
  id: string;
  name: string;
  hint: string;
}

export const POWER_BERRIES: PowerBerryDef[] = [
  { id: 'pb_story_ch1', name: 'Power Berry Warisan', hint: 'Selesaikan Bab 1 Alur Cerita (Akar Pertama).' },
  { id: 'pb_goddess', name: 'Power Berry Dewi Panen', hint: 'Berikan 3× persembahan ke Kolam/Altar Dewi Panen.' },
  { id: 'pb_tv_shop', name: 'Power Berry TV Shopping', hint: 'Pesan dari Ch.4 TV Shopping di dalam Rumah Kita.' },
  { id: 'pb_hoe_lucky', name: 'Power Berry Tanah Subur', hint: 'Cangkul tanah kebun — muncul saat mencangkul ≥20 petak!' },
  { id: 'pb_mine_floor', name: 'Power Berry Batu Dalam', hint: 'Pecahkan batu/bijih di Gua Tambang Lantai 4 atau lebih dalam.' },
  { id: 'pb_fishing', name: 'Power Berry Ombak Laut', hint: 'Memancing di Pantai Selatan (dijamin setelah total ≥6 ikan).' },
  { id: 'pb_festival', name: 'Power Berry Juara Festival', hint: 'Menangkan Festival Desa atau Mini-Game 🐓 Adu Ayam!' },
  { id: 'pb_sprites', name: 'Power Berry Kurcaci', hint: 'Capai 3❤️ persahabatan dengan salah satu Kurcaci Kebun.' },
  { id: 'pb_story_ch3', name: 'Power Berry Hutan & Gua', hint: 'Selesaikan Bab 3 Alur Cerita (Bisikan Hutan & Penjaga Api).' },
  { id: 'pb_island', name: 'Power Berry Pulau Kenangan', hint: 'Kunjungi Mercusuar Sunset di Pulau Kenangan.' },
];

export type HarvestSpriteId = 'biru' | 'hijau' | 'merah';

export interface HarvestSpriteDef {
  id: HarvestSpriteId;
  name: string;
  color: string;
  sprite: string;
  face: string;
  job: 'water' | 'harvest' | 'animals';
  jobLabel: string;
  bio: string;
  loves: string[];
}

export const HARVEST_SPRITES: HarvestSpriteDef[] = [
  {
    id: 'biru',
    name: 'Kurcaci Biru (Aqua)',
    color: '#38bdf8',
    sprite: 'SpriteBlue',
    face: 'assets/chars/SpriteBlue_face.png',
    job: 'water',
    jobLabel: '💧 Menyiram Kebun Otomatis',
    bio: 'Kurcaci periang pecinta air hujan! Rajin menyiram petak tanaman kebun kalian setiap pagi.',
    loves: ['dish_kue_madu', 'honey_flower', 'honey_wild', 'crop_stroberi', 'snack_bread', 'wild_berry'],
  },
  {
    id: 'hijau',
    name: 'Kurcaci Hijau (Rimbo)',
    color: '#4ade80',
    sprite: 'SpriteGreen',
    face: 'assets/chars/SpriteGreen_face.png',
    job: 'harvest',
    jobLabel: '🌾 Memanen & Mengirim Panen',
    bio: 'Kurcaci gesit penjaga daun! Memetik hasil panen matang langsung ke Kotak Kirim setiap pagi.',
    loves: ['dish_kue_madu', 'honey_flower', 'honey_wild', 'crop_tomat', 'crop_wortel', 'wild_berry'],
  },
  {
    id: 'merah',
    name: 'Kurcaci Merah (Bara)',
    color: '#f87171',
    sprite: 'SpriteRed',
    face: 'assets/chars/SpriteRed_face.png',
    job: 'animals',
    jobLabel: '🐄 Merawat & Memberi Pakan Ternak',
    bio: 'Kurcaci ramah sahabat hewan! Memberi pakan, menyikat, dan mengirim hasil ternak setiap pagi.',
    loves: ['dish_kue_madu', 'spa_egg', 'egg', 'milk', 'honey_wild', 'snack_bread'],
  },
];

export const HARVEST_SPRITE_BY_ID: Record<HarvestSpriteId, HarvestSpriteDef> = Object.fromEntries(
  HARVEST_SPRITES.map((s) => [s.id, s])
) as Record<HarvestSpriteId, HarvestSpriteDef>;

export interface TvShopItemDef {
  id: string;
  name: string;
  icon: string;
  price: number;
  desc: string;
  perkLabel: string;
}

export const TV_SHOP_CATALOG: TvShopItemDef[] = [
  {
    id: 'tv_vase',
    name: 'Vas Bunga Harum',
    icon: 'assets/items/tv_vase.png',
    price: 350,
    desc: 'Menghiasi meja Rumah Kita — setiap bangun tidur pagi, memulihkan +10⚡ ekstra & hapus semua kelelahan!',
    perkLabel: '+10⚡ Pagi & Segar',
  },
  {
    id: 'tv_brush',
    name: 'Sikat Ternak Perak',
    icon: 'assets/items/tv_brush.png',
    price: 420,
    desc: 'Sikat lembut klasik Harvest Moon — menyikat ternak & Kuda memberi bonus hati ganda + efek kilau!',
    perkLabel: '2× Hati Sikat Ternak',
  },
  {
    id: 'tv_bell',
    name: 'Lonceng Merumput Emas',
    icon: 'assets/items/tv_bell.png',
    price: 480,
    desc: 'Membunyikan lonceng memanggil seluruh ternak merumput ceria (+kebahagiaan & hemat pakan jerami)!',
    perkLabel: 'Merumput + Hati Ekstra',
  },
  {
    id: 'tv_basket',
    name: 'Keranjang Panen Desa',
    icon: 'assets/items/tv_basket.png',
    price: 600,
    desc: 'Keranjang anyaman legendaris! Bonus +12% harga jual semua hasil panen & ternak di Kotak Kirim!',
    perkLabel: '+12% Harga Kirim',
  },
  {
    id: 'tv_seasoning',
    name: 'Set Bumbu Dapur Lengkap',
    icon: 'assets/items/tv_seasoning.png',
    price: 650,
    desc: 'Koleksi rempah TV Dapur Desa! Semua makanan buatan dapur memulihkan +25% Energi & HP lebih besar!',
    perkLabel: '+25% Efek Masakan',
  },
  {
    id: 'tv_power_berry',
    name: '🍓 Power Berry Eksklusif TV',
    icon: 'assets/items/power_berry.png',
    price: 900,
    desc: 'Buah legenda edisi terbatas TV Shopping! Permanen menaikkan Max Energi (+15⚡) seluruh pemain!',
    perkLabel: '+15 Max Energi Permanen',
  },
];

export interface TvCookingShowDef {
  recipeId: string;
  title: string;
  hostText: string;
  tip: string;
}

export const TV_COOKING_SHOWS: TvCookingShowDef[] = [
  {
    recipeId: 'cook_ramen_onsen',
    title: '🍜 Episode 1: Ramen Telur Onsen',
    hostText: '“Selamat pagi pemirsa Dapur Desa! Rahasia Chef hari ini: bawa 1 Telur ke Kolam Onsen Hutan untuk membuat Telur Rebus Onsen, lalu masak bersama Wortel!”',
    tip: 'Resep Ramen Telur Onsen (+95⚡ & hapus lelah) kini terbuka di Dapur Kita!',
  },
  {
    recipeId: 'cook_kari_desa',
    title: '🍛 Episode 2: Kari Hangat Desa',
    hostText: '“Musim dingin atau habis kehujanan? Masak Kentang + Wortel + Susu Murni jadi Kari Hangat Desa favorit warga!”',
    tip: 'Resep Kari Hangat Desa (+90⚡ & +60❤️) kini terbuka di Dapur Kita!',
  },
  {
    recipeId: 'cook_kue_madu',
    title: '🍰 Episode 3: Kue Madu Kurcaci',
    hostText: '“Ingin cepat akrab dengan 3 Kurcaci Kebun? Panggang Madu Liar + Telur + Susu jadi Kue Madu — mereka paling suka kue ini!”',
    tip: 'Resep Kue Madu Kurcaci (+100⚡ & hadiah terbaik Kurcaci) kini terbuka di Dapur Kita!',
  },
];

export const TV_SECRET_TIPS: { title: string; text: string }[] = [
  {
    title: '🥚 Rahasia Telur Rebus Onsen',
    text: 'Pegang Telur Segar lalu dekati Kolam Air Panas (Onsen) di Hutan Rahasia — kamu bisa merebusnya jadi Telur Rebus Onsen yang super lezat!',
  },
  {
    title: '✨ Memanggil Dewi Panen',
    text: 'Kunjungi Altar Dewi Panen di tepi Kolam Kebun atau Hutan Rahasia lalu persembahkan hasil panen/bunga. Setelah 3× persembahan, Dewi Panen memberimu Power Berry!',
  },
  {
    title: '🧚 Bantuan Kurcaci Kebun',
    text: 'Di tenggara Alun-Alun ada Pondok Kurcaci! Beri mereka hadiah (Madu, Stroberi, atau Roti) hingga 1❤️ lalu ajak mereka membantu menyiram, panen, & merawat ternak!',
  },
  {
    title: '⏳ Waktu Santai Dalam Rumah',
    text: 'Saat berada di dalam Rumah Kita atau Rumah Kaca, jam desa otomatis berhenti sejenak — manfaatkan untuk memasak, menonton TV, & mendekorasi tanpa terburu-buru!',
  },
  {
    title: '🐓 Ayam Juara & Telur Emas',
    text: 'Ikutkan ayam kesayanganmu di Mini-Game Adu Ayam (Chicken Sumo) lewat menu Kandang Ternak! Ayam pemenang jadi Juara & rutin bertelur 🌟 Emas!',
  },
  {
    title: '🐎 Kuda Pribadi & Pelana',
    text: 'Adopsi Anak Kuda di Kandang Ternak! Sikat tiap hari agar cepat dewasa, lalu tunggangi (+60% kecepatan lari) & gunakan Kantong Pelana untuk menjual panen langsung!',
  },
];
