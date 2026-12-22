import type { Condition, I18n, Option, SurveyVersion } from '@jajak/survey-schema';

export interface SampleSurvey {
  slug: string;
  summary: I18n;
  minutes: number;
  version: SurveyVersion;
  /** Stands in for the live counters the Java service will own. */
  fullQuotaIds: string[];
}

const option = (id: string, en: string, idText: string): Option => ({ id, label: { en, id: idText } });
const ageIs = (...ages: string[]): Condition => ({ question: 'childAge', op: 'in', value: ages });

export const surveys: SampleSurvey[] = [
  {
    slug: 'a-day-with-your-child',
    summary: {
      en: 'Meals, sleep, screens and how you are holding up.',
      id: 'Soal makan, tidur, gawai, dan kabar Anda sendiri.',
    },
    minutes: 3,
    fullQuotaIds: ['surabaya'],
    version: {
      surveyId: 'day',
      version: 1,
      publishedAt: '2026-12-20T00:00:00Z',
      title: { en: 'A day with your child', id: 'Sehari bersama anak' },
      intro: {
        en: 'Tell us what an ordinary day looks like at home. Think of your youngest child when you answer.',
        id: 'Ceritakan hari yang biasa di rumah Anda. Jawab dengan membayangkan anak bungsu Anda.',
      },
      pages: [
        {
          id: 'child',
          title: { en: 'Your family', id: 'Keluarga Anda' },
          questions: [
            {
              id: 'childAge',
              type: 'single',
              required: true,
              label: { en: 'How old is your youngest child?', id: 'Berapa usia anak bungsu Anda?' },
              options: [
                option('baby', 'Under 1 year', 'Di bawah 1 tahun'),
                option('toddler', '1 to 3 years', '1–3 tahun'),
                option('preschool', '4 to 6 years', '4–6 tahun'),
                option('school', '7 to 12 years', '7–12 tahun'),
              ],
            },
            {
              id: 'city',
              type: 'dropdown',
              required: true,
              label: { en: 'Where do you live?', id: 'Anda tinggal di mana?' },
              options: [
                option('jakarta', 'Jakarta', 'Jakarta'),
                option('bandung', 'Bandung', 'Bandung'),
                option('surabaya', 'Surabaya', 'Surabaya'),
                option('medan', 'Medan', 'Medan'),
                option('makassar', 'Makassar', 'Makassar'),
                option('other', 'Somewhere else', 'Kota atau daerah lain'),
              ],
            },
          ],
        },
        {
          id: 'meals',
          title: { en: 'Meals', id: 'Makan' },
          questions: [
            {
              id: 'milk',
              type: 'multiple',
              required: true,
              showIf: ageIs('baby', 'toddler'),
              label: { en: 'What does your child eat or drink on a usual day?', id: 'Apa yang biasa dimakan atau diminum anak dalam sehari?' },
              options: [
                option('breast', 'Breast milk', 'ASI'),
                option('formula', 'Formula', 'Susu formula'),
                option('solids', 'Solid food', 'Makanan padat atau MPASI'),
              ],
            },
            {
              id: 'solidsAge',
              type: 'number',
              required: true,
              showIf: { question: 'milk', op: 'equals', value: 'solids' },
              label: { en: 'At how many months did they start solid food?', id: 'Mulai makan makanan padat di usia berapa bulan?' },
              validation: { min: 1, max: 36 },
              unit: 'month',
            },
            {
              id: 'breakfast',
              type: 'single',
              required: true,
              showIf: ageIs('preschool', 'school'),
              label: { en: 'Who usually makes breakfast?', id: 'Siapa yang biasanya menyiapkan sarapan?' },
              options: [
                option('me', 'I do', 'Saya sendiri'),
                option('partner', 'My partner', 'Pasangan saya'),
                option('family', 'Another relative', 'Anggota keluarga lain'),
                option('buy', 'We buy it', 'Beli di luar'),
                option('skip', 'We often skip it', 'Sering tidak sarapan'),
              ],
            },
          ],
        },
        {
          id: 'rest',
          title: { en: 'Sleep and screens', id: 'Tidur dan gawai' },
          questions: [
            {
              id: 'wakes',
              type: 'number',
              required: true,
              showIf: ageIs('baby', 'toddler'),
              label: { en: 'How many times did your child wake up last night?', id: 'Semalam anak terbangun berapa kali?' },
              help: { en: 'Enter 0 if they slept through.', id: 'Isi 0 kalau tidurnya nyenyak sampai pagi.' },
              validation: { min: 0, max: 20 },
            },
            {
              id: 'screens',
              type: 'number',
              required: true,
              showIf: ageIs('preschool', 'school'),
              label: { en: 'How many hours of screen time did they have yesterday?', id: 'Kemarin anak menatap layar berapa jam?' },
              help: { en: 'Phone, tablet and TV together. Round to the nearest hour.', id: 'Gabungkan HP, tablet, dan TV. Bulatkan ke jam terdekat.' },
              validation: { min: 0, max: 24 },
              unit: 'hour',
            },
          ],
        },
        {
          id: 'school',
          title: { en: 'Getting to school', id: 'Berangkat sekolah' },
          questions: [
            {
              id: 'travel',
              type: 'single',
              required: true,
              showIf: ageIs('school'),
              label: { en: 'How does your child get to school?', id: 'Anak berangkat sekolah naik apa?' },
              options: [
                option('walk', 'Walking or cycling', 'Jalan kaki atau bersepeda'),
                option('motorbike', 'Motorbike', 'Motor'),
                option('car', 'Car', 'Mobil'),
                option('shuttle', 'School shuttle or public transport', 'Jemputan atau angkutan umum'),
              ],
            },
          ],
        },
        {
          id: 'you',
          title: { en: 'And you?', id: 'Kalau Anda sendiri?' },
          questions: [
            {
              id: 'rested',
              type: 'rating',
              required: true,
              label: { en: 'How rested do you feel this week?', id: 'Minggu ini, seberapa cukup istirahat Anda?' },
              validation: { min: 1, max: 10 },
              scaleLabels: {
                low: { en: 'worn out', id: 'lelah sekali' },
                high: { en: 'well rested', id: 'segar' },
              },
            },
            {
              id: 'checkup',
              type: 'date',
              required: false,
              label: { en: 'When was your child’s last health check?', id: 'Kapan terakhir kali anak periksa kesehatan?' },
            },
            {
              id: 'hardest',
              type: 'longText',
              required: false,
              label: { en: 'What is the hardest part of the day?', id: 'Bagian mana yang paling berat dalam sehari?' },
              validation: { maxLength: 500 },
            },
          ],
        },
      ],
      quotas: [
        { id: 'jakarta', label: 'Jakarta', cap: 200, whenFull: 'screenOut', match: { question: 'city', op: 'equals', value: 'jakarta' } },
        { id: 'surabaya', label: 'Surabaya', cap: 50, whenFull: 'screenOut', match: { question: 'city', op: 'equals', value: 'surabaya' } },
      ],
    },
  },
  {
    slug: 'snack-box',
    summary: { en: 'What children really eat between meals.', id: 'Apa yang sebenarnya dimakan anak di sela makan.' },
    minutes: 1,
    fullQuotaIds: [],
    version: {
      surveyId: 'snack',
      version: 1,
      publishedAt: '2026-12-20T00:00:00Z',
      title: { en: 'What’s in the snack box?', id: 'Isi kotak camilan' },
      intro: { en: 'Four quick questions about today’s snacks.', id: 'Empat pertanyaan singkat tentang camilan hari ini.' },
      pages: [
        {
          id: 'today',
          title: { en: 'Today’s snack', id: 'Camilan hari ini' },
          questions: [
            {
              id: 'snack',
              type: 'single',
              required: true,
              label: { en: 'What was your child’s main snack today?', id: 'Apa camilan utama anak Anda hari ini?' },
              options: [
                option('fruit', 'Fruit', 'Buah'),
                option('fried', 'Fried snacks', 'Gorengan'),
                option('biscuit', 'Biscuits or sweets', 'Biskuit atau permen'),
                option('none', 'No snack today', 'Tidak ngemil'),
              ],
            },
            {
              id: 'chosenBy',
              type: 'single',
              required: true,
              showIf: { question: 'snack', op: 'notEquals', value: 'none' },
              label: { en: 'Who chose it?', id: 'Siapa yang memilih camilannya?' },
              options: [option('child', 'My child', 'Anak saya'), option('adult', 'An adult', 'Orang dewasa')],
            },
          ],
        },
        {
          id: 'opinion',
          title: { en: 'Your view', id: 'Pendapat Anda' },
          questions: [
            {
              id: 'happy',
              type: 'rating',
              required: true,
              label: { en: 'How happy are you with what your child snacks on?', id: 'Seberapa puas Anda dengan camilan anak?' },
              validation: { min: 1, max: 5 },
              scaleLabels: { low: { en: 'not happy', id: 'tidak puas' }, high: { en: 'very happy', id: 'sangat puas' } },
            },
            {
              id: 'favourite',
              type: 'shortText',
              required: false,
              label: { en: 'Which snack do they always ask for?', id: 'Camilan apa yang selalu diminta anak?' },
              validation: { maxLength: 80 },
            },
          ],
        },
      ],
      quotas: [],
    },
  },
];
