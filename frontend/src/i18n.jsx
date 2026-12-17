import { createContext, useContext, useEffect, useState } from 'react';
import { APP_STRINGS } from './appStrings.js';

const STRINGS = {
  ar: {
    meta: {
      title: 'مانجا عربي — ترجم المانجا إلى العربية',
    },
    nav: {
      how: 'كيف يعمل',
      features: 'المميزات',
      signIn: 'تسجيل الدخول',
      start: 'ابدأ مجاناً',
      switchTo: 'English',
    },
    hero: {
      line1: 'خلّي المانجا',
      line2: 'بالعربي!',
      sub: 'ارفع صفحات المانجا أو فصلاً كاملاً، واستلمها مترجمة إلى العربية داخل فقاعات الكلام، من اليمين إلى اليسار. ملفاتك خاصة بك وحدك.',
      primary: 'ابدأ الترجمة مجاناً',
      secondary: 'كيف يعمل؟',
      noCard: 'بدون بطاقة ائتمان',
      private: 'ملفاتك لا يراها غيرك',
    },
    compare: {
      from: 'الترجمة من',
      original: 'الأصل',
      translated: 'بالعربي',
      handle: 'اسحب للمقارنة بين الأصل والترجمة',
      caption: 'مشهد توضيحي رُسم لهذا العرض',
      joke: 'شرايك برسمنا؟ تعبنا عليه!',
      sources: { ja: 'اليابانية', ko: 'الكورية', zh: 'الصينية', en: 'الإنجليزية' },
    },
    ticker: {
      to: 'العربية',
      facts: [
        { icon: 'lock', text: 'خاص بك وحدك' },
        { icon: 'zip', text: 'ZIP و CBZ' },
        { icon: 'layers', text: 'متابعة كل صفحة' },
        { icon: 'download', text: 'حمّل الفصل كاملاً' },
      ],
    },
    how: {
      title: 'كيف يعمل',
      mascot: 'ثلاث خطوات بس!',
      steps: [
        {
          title: 'ارفع المانجا',
          body: 'صفحات منفردة أو فصل كامل بصيغة ZIP أو CBZ. نقبل PNG و JPG و WEBP.',
        },
        {
          title: 'اختر الإعدادات',
          body: 'حدّد لغة المصدر وأسلوب العربية: فصحى، أو عامية، أو مصرية، أو خليجية.',
        },
        {
          title: 'اقرأ وحمّل',
          body: 'تُعالج كل صفحة على حدة. اقرأ الترجمة في القارئ المدمج، ثم حمّل الفصل كاملاً.',
        },
      ],
    },
    features: {
      title: 'ماذا ستحصل عليه',
      items: [
        {
          title: 'عربي صحيح داخل الفقاعات',
          body: 'حروف متصلة ومُشكّلة بشكل سليم، واتجاه من اليمين إلى اليسار، وحجم خط يناسب كل فقاعة. ليس مجرد نص ملصوق فوق الصورة.',
        },
        { title: 'خاص بك وحدك', body: 'لا مكتبة عامة ولا مشاركة. ترجماتك وملفاتك لا يراها أحد غيرك.' },
        { title: 'متابعة كل صفحة', body: 'تابع تقدّم كل صفحة، وأعد محاولة الصفحة المتعثرة دون إعادة الفصل.' },
        { title: 'لغات مصدر متعددة', body: 'اليابانية والكورية والصينية والإنجليزية، مع اكتشاف تلقائي للغة.' },
        { title: 'أسلوب العربية', body: 'فصحى، أو عامية، أو مصرية، أو خليجية. أنت تختار.' },
        { title: 'قارئ مدمج وتحميل', body: 'قارن الأصل بالترجمة في القارئ، ثم حمّل صفحة واحدة أو الفصل كاملاً.' },
      ],
    },
    cta: {
      lines: ['مانجاك.', 'لغتك.', 'على طريقتك.'],
      punch: 'خلّي المانجا بالعربي!',
      button: 'ابدأ الترجمة مجاناً',
      note: 'بدون بطاقة ائتمان',
    },
    footer: {
      disclaimer: 'أداة خاصة لترجمة المانجا. أنت مسؤول عن التأكد من أن لديك الحق في ترجمة المحتوى الذي ترفعه. راجع شروط الخدمة وسياسة الخصوصية.',
      navLabel: 'روابط الموقع',
      links: { terms: 'الشروط', privacy: 'الخصوصية', copyright: 'حقوق النشر', contact: 'تواصل معنا' },
    },
  },

  en: {
    meta: {
      title: 'Manga3arabi — Translate Manga into Arabic',
    },
    nav: {
      how: 'How It Works',
      features: 'Features',
      signIn: 'Sign In',
      start: 'Get Started',
      switchTo: 'العربية',
    },
    hero: {
      line1: 'Your Manga.',
      line2: 'In Arabic!',
      sub: 'Upload manga pages or a whole chapter and get them back in Arabic, right-to-left, inside the speech bubbles. Your files stay private to you.',
      primary: 'Start Translating Free',
      secondary: 'How It Works',
      noCard: 'No credit card',
      private: 'No one else sees your files',
    },
    compare: {
      from: 'Translate from',
      original: 'Original',
      translated: 'Arabic',
      handle: 'Drag to compare the original and the translation',
      caption: 'Illustrative scene drawn for this demo',
      joke: 'Rate our art? We tried our best!',
      sources: { ja: 'Japanese', ko: 'Korean', zh: 'Chinese', en: 'English' },
    },
    ticker: {
      to: 'Arabic',
      facts: [
        { icon: 'lock', text: 'Private to you' },
        { icon: 'zip', text: 'ZIP and CBZ' },
        { icon: 'layers', text: 'Page-by-page progress' },
        { icon: 'download', text: 'Download the full chapter' },
      ],
    },
    how: {
      title: 'How It Works',
      mascot: 'Just three steps!',
      steps: [
        {
          title: 'Upload Your Manga',
          body: 'Single pages or a whole chapter as ZIP or CBZ. PNG, JPG, and WEBP all work.',
        },
        {
          title: 'Pick Your Settings',
          body: 'Choose the source language and the Arabic style: Standard, Casual, Egyptian, or Gulf.',
        },
        {
          title: 'Read and Download',
          body: 'Each page is processed on its own. Read it in the built-in reader, then download the chapter.',
        },
      ],
    },
    features: {
      title: 'What You Get',
      items: [
        {
          title: 'Real Arabic Inside the Bubbles',
          body: 'Connected, properly shaped letters, right-to-left flow, and font sizes fitted to each bubble. Not text pasted on top of the image.',
        },
        { title: 'Private to You', body: 'No public library, no sharing. Your translations and files are seen by no one else.' },
        { title: 'Page-by-Page Progress', body: 'Follow every page and retry a failed one without restarting the chapter.' },
        { title: 'Several Source Languages', body: 'Japanese, Korean, Chinese, and English, with automatic detection.' },
        { title: 'Your Arabic Style', body: 'Standard, Casual, Egyptian, or Gulf. You choose.' },
        { title: 'Built-In Reader and Downloads', body: 'Compare original and translation in the reader, then download a page or the whole chapter.' },
      ],
    },
    cta: {
      lines: ['Your manga.', 'Your language.', 'Your way.'],
      punch: 'خلّي المانجا بالعربي!',
      button: 'Start Translating Free',
      note: 'No credit card',
    },
    footer: {
      disclaimer: 'A private manga translation tool. You are responsible for making sure you have the right to translate the content you upload. See our Terms of Service and Privacy Policy.',
      navLabel: 'Site links',
      links: { terms: 'Terms', privacy: 'Privacy', copyright: 'Copyright', contact: 'Contact' },
    },
  },
};

STRINGS.ar.app = APP_STRINGS.ar;
STRINGS.en.app = APP_STRINGS.en;

const LanguageContext = createContext(null);

function readSavedLanguage() {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (fromUrl === 'en' || fromUrl === 'ar') return fromUrl;
  const saved = localStorage.getItem('lang');
  return saved === 'en' ? 'en' : 'ar';
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(readSavedLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = STRINGS[lang].meta.title;
    localStorage.setItem('lang', lang);
  }, [lang]);

  function toggleLanguage() {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }

  return (
    <LanguageContext.Provider value={{ lang, t: STRINGS[lang], toggleLanguage, setLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
