// Minimal zero-dependency i18n: English source strings as keys, Arabic default UI
const LANG_KEY = 'folio_lang';
export const LOCALES = {
  ar: { name: 'العربية', dir: 'rtl', locale: 'ar' },
  en: { name: 'English', dir: 'ltr', locale: 'en' }
};

const AR = {
  // Static shell & navigation
  'Skip to files': 'تخطَّ إلى الملفات',
  'Workspace navigation': 'التنقل في مساحة العمل',
  'Go to All Files': 'الانتقال إلى كل الملفات',
  'Close menu': 'إغلاق القائمة',
  'Open menu': 'فتح القائمة',
  'Add / Upload': 'إضافة / رفع',
  'Library': 'المكتبة',
  'Folders': 'المجلدات',
  'New folder': 'مجلد جديد',
  'Types': 'الأنواع',
  'Tags &amp; Labels': 'الوسوم والتسميات',
  'Tools': 'الأدوات',
  'Folio Pro': 'Folio Pro',
  'Storage': 'المساحة',
  'Install as App': 'تثبيت كتطبيق',
  'Works offline on phone &amp; PC': 'يعمل دون اتصال على الهاتف والحاسوب',
  'Current location': 'الموقع الحالي',
  'Search files': 'البحث في الملفات',
  'Search files, tags, or text inside docs…': 'ابحث في الملفات أو الوسوم أو محتوى المستندات… (جرّب type:image أو tag:عمل)',
  'Clear search': 'مسح البحث',
  'Command Palette (Ctrl+K)': 'لوحة الأوامر (Ctrl+K)',
  'Switch light / dark theme': 'تبديل المظهر الفاتح / الداكن',
  'Upload': 'رفع',
  'Add files': 'إضافة ملفات',
  'Copy all to workspace': 'نسخ الكل إلى مساحة العمل',
  'Disconnect': 'فصل',
  'Sort & arrange': 'الترتيب والتنظيم',
  'Sort files': 'ترتيب الملفات',
  'Manual order': 'ترتيب يدوي',
  'Newest first': 'الأحدث أولاً',
  'Oldest first': 'الأقدم أولاً',
  'Name (A → Z)': 'الاسم (أ → ي)',
  'Name (Z → A)': 'الاسم (ي → أ)',
  'Largest first': 'الأكبر أولاً',
  'Smallest first': 'الأصغر أولاً',
  'File type': 'نوع الملف',
  'View layout': 'شكل العرض',
  'Grid view': 'عرض شبكي',
  'List view': 'عرض قائمة',
  'Select multiple files': 'تحديد عدة ملفات',
  'Bulk actions': 'إجراءات جماعية',
  'selected': 'محدد',
  'Quick navigation': 'تنقل سريع',
  'Drop files to add to Folio': 'أفلت الملفات لإضافتها إلى Folio',
  'They will be saved locally and ready to preview immediately.': 'ستُحفظ محلياً وتكون جاهزة للمعاينة فوراً.',

  // Titles & meta
  'Folio — Quick File Manager': 'Folio — مدير الملفات السريع',
  'Fast, offline-first file manager with built-in quick previews, smart search, folders, tags, and drag-and-drop arrangement. Works on phone and computer and installs as an app.': 'مدير ملفات سريع يعمل دون اتصال، مع معاينة فورية وبحث ذكي ومجلدات ووسوم وسحب وإفلات. يعمل على الهاتف والحاسوب ويمكن تثبيته كتطبيق.',

  // Views & labels
  'All Files': 'كل الملفات',
  'Recents': 'الأحدث',
  'Starred': 'المميزة',
  'Unfiled': 'غير مصنفة',
  'Trash': 'المهملات',
  'Offline Workspace': 'مساحة عمل دون اتصال',
  'Local · {name}': 'محلي · {name}',
  'Mounted folder: {name} ({n} files)': 'مجلد مُثبّت: {name} ({n} ملف)',
  'Offline': 'دون اتصال',
  'Reload': 'إعادة تحميل',
  'A new version is available': 'يتوفر إصدار جديد',
  'Images': 'صور',
  'PDFs': 'PDF',
  'Docs': 'مستندات',
  'Code': 'أكواد',
  'Audio': 'صوت',
  'Video': 'فيديو',
  'Image': 'صورة',
  'Files': 'ملفات',
  'Folder': 'مجلد',
  'Search': 'بحث',
  'Clear all': 'مسح الكل',
  'No folders yet': 'لا توجد مجلدات بعد',
  'Add tags to organize faster': 'أضف وسوماً لتنظيم أسرع',
  'Filter by {name}': 'تصفية حسب {name}',
  'Switch local folder': 'تغيير المجلد المحلي',
  'Open local folder': 'فتح مجلد محلي',
  'Find duplicates': 'البحث عن المكررات',
  'Workspace insights': 'إحصاءات مساحة العمل',
  'Export all as ZIP': 'تصدير الكل كملف ZIP',
  'Export all files as ZIP': 'تصدير كل الملفات كملف ZIP',
  'Backup workspace': 'نسخ احتياطي لمساحة العمل',
  'Import backup': 'استيراد نسخة احتياطية',
  'Keyboard shortcuts': 'اختصارات لوحة المفاتيح',
  'Type': 'النوع',
  'Size': 'الحجم',
  'item': 'عنصر',
  'items': 'عناصر',
  'file': 'ملف',
  'files': 'ملفات',
  'Restore': 'استعادة',
  'Delete forever': 'حذف نهائي',
  'Move': 'نقل',
  'Rename': 'إعادة تسمية',
  'Tags': 'وسوم',
  'Label': 'تسمية',
  'Star': 'تمييز',
  'Copy': 'نسخ',
  'Share': 'مشاركة',
  'Matching Files': 'الملفات المطابقة',
  'Drop files onto a folder to move': 'أفلت الملفات على مجلد لنقلها',
  'Drag cards to arrange order': 'اسحب البطاقات لترتيبها',
  'Select file': 'تحديد الملف',
  'More options': 'خيارات أكثر',
  'Unstar': 'إزالة التمييز',
  'Items in Trash can be restored or deleted permanently.': 'يمكن استعادة العناصر من المهملات أو حذفها نهائياً.',
  'Empty Trash': 'إفراغ المهملات',
  'No matching files': 'لا توجد ملفات مطابقة',
  'Try a different keyword or clear your active filters.': 'جرّب كلمة أخرى أو امسح عوامل التصفية.',
  'Clear filters': 'مسح عوامل التصفية',
  'Trash is empty': 'المهملات فارغة',
  'Deleted files appear here first so you can restore them anytime.': 'تظهر الملفات المحذوفة هنا أولاً لتتمكن من استعادتها متى شئت.',
  'No starred files yet': 'لا توجد ملفات مميزة بعد',
  'Tap the star on any file to keep quick access to your favorites.': 'اضغط النجمة على أي ملف للوصول السريع إلى المفضلة.',
  'This space is empty': 'هذه المساحة فارغة',
  'Drop files anywhere here, upload from your phone or computer, or create a folder to get organized.': 'أفلت الملفات هنا، أو ارفعها من الهاتف أو الحاسوب، أو أنشئ مجلداً لتنظيمها.',
  'Upload files': 'رفع ملفات',
  'Themes': 'المظهر',
  'Undo': 'تراجع',
  'Saved': 'تم الحفظ',

  // Dialogs & menus
  'Cancel': 'إلغاء',
  'Close': 'إغلاق',
  'Save': 'حفظ',
  'Apply': 'تطبيق',
  'Got it': 'حسناً',
  'Download': 'تنزيل',
  'File details': 'تفاصيل الملف',
  'Copied content to clipboard': 'تم نسخ المحتوى إلى الحافظة',
  'Clipboard unavailable': 'الحافظة غير متاحة',
  'Find': 'بحث',
  'Find in document': 'بحث داخل المستند',
  'Find in document…': 'ابحث داخل المستند…',
  'Previous match': 'النتيجة السابقة',
  'Next match': 'النتيجة التالية',
  'Color label': 'تسمية اللون',
  'Edit tags for {n} files': 'تعديل وسوم {n} ملفات',
  'Add tags (comma separated)': 'إضافة وسوم (مفصولة بفواصل)',
  'Remove tags': 'إزالة وسوم',
  'Tags apply to every selected file.': 'تُطبَّق الوسوم على كل الملفات المحددة.',
  'work, invoice, 2026': 'عمل، فاتورة، 2026',
  'optional': 'اختياري',
  'Copied "{name}"': 'تم نسخ "{name}"',
  'Duplicated {n} files': 'تم تكرار {n} ملفات',
  'Copying is available for workspace files.': 'النسخ متاح لملفات مساحة العمل.',
  'Switch to your Folio workspace to edit tags.': 'انتقل إلى مساحة عمل Folio لتعديل الوسوم.',
  'Switch to your Folio workspace to change labels.': 'انتقل إلى مساحة عمل Folio لتغيير التسميات.',
  'Updated tags on {n} files': 'تم تحديث وسوم {n} ملفات',
  'Updated label on {n} files': 'تم تحديث تسمية {n} ملفات',
  'Could not load the preview engine.': 'تعذر تحميل محرك المعاينة.',
  'Duplicate files': 'الملفات المكررة',
  'Duplicate': 'مكرر',
  'Keep': 'إبقاء',
  'Group {n}': 'المجموعة {n}',
  'Move duplicates to Trash': 'نقل المكررات إلى المهملات',
  'Moved {n} duplicates to Trash': 'تم نقل {n} مكرراً إلى المهملات',
  'Duplicate finder works on workspace files only.': 'مكتشف المكررات يعمل على ملفات مساحة العمل فقط.',
  'Scanning {n} candidate files…': 'جارٍ فحص {n} ملفاً مرشحاً…',
  'No duplicates found — everything is unique.': 'لا توجد مكررات — كل شيء فريد.',
  '{count} duplicate groups · {size} could be freed': '{count} مجموعات مكررة · يمكن تحرير {size}',
  'Starred {n} files': 'تم تمييز {n} ملفات',
  'Unstarred {n} files': 'تم إلغاء تمييز {n} ملفات',
  'Moved {n} {unit} to Trash': 'تم نقل {n} {unit} إلى المهملات',
  'Restored {n} files': 'تمت استعادة {n} ملفات',
  'Shared {n} files': 'تمت مشاركة {n} ملفات',
  'Sharing is not supported here — downloaded the file instead': 'المشاركة غير مدعومة هنا — تم تنزيل الملف بدلاً من ذلك',
  'Just now': 'الآن',
  '{n}m ago': 'قبل {n} د',
  '{n}h ago': 'قبل {n} س',
  '{n}d ago': 'قبل {n} ي',
  'Yesterday': 'أمس',
  '{size} used of {quota}': '{size} مستخدمة من {quota}',

  // Keyboard shortcuts
  'Open command palette': 'فتح لوحة الأوامر',
  'Focus search': 'التركيز على البحث',
  'Select all visible files': 'تحديد كل الملفات الظاهرة',
  'Select a range': 'تحديد نطاق',
  'Preview selected file': 'معاينة الملف المحدد',
  'Previous / next file in preview': 'الملف السابق / التالي في المعاينة',
  'Rename selected file': 'إعادة تسمية الملف المحدد',
  'Find inside preview': 'بحث داخل المعاينة',
  'Move selected files to Trash': 'نقل الملفات المحددة إلى المهملات',
  'Undo last action': 'التراجع عن آخر إجراء',
  'Close preview or dialog': 'إغلاق المعاينة أو النافذة',
  'Show this help': 'عرض هذه المساعدة',

  // Colors
  'Red': 'أحمر',
  'Orange': 'برتقالي',
  'Yellow': 'أصفر',
  'Green': 'أخضر',
  'Blue': 'أزرق',
  'Purple': 'بنفسجي',
  'Pink': 'وردي',
  'Gray': 'رمادي',
  'Cyan': 'سماوي',
  'Indigo': 'نيلي',
  'Teal': 'أزرق مخضر',

  // Language
  'Switch language': 'تغيير اللغة',
  'Switch language to {lang}': 'تغيير اللغة إلى {lang}',
  'English': 'English',
  'العربية': 'العربية',

  // Preview & devices
  'File preview': 'معاينة الملف',
  'Loading preview…': 'جارٍ تحميل المعاينة…',
  'Loading PDF…': 'جارٍ تحميل PDF…',
  'PDF preview': 'معاينة PDF',
  'Open': 'فتح',
  'Open full PDF': 'فتح PDF كاملاً',
  'Speed': 'السرعة',
  'Fit': 'ملاءمة',
  'Rotate': 'تدوير',
  'Source': 'المصدر',
  'Preview': 'معاينة',
  'Table': 'جدول',
  'Formatted': 'منسق',
  'Raw': 'خام',
  'Edit': 'تحرير',
  'Details': 'التفاصيل',
  'Name': 'الاسم',
  'Location': 'الموقع',
  'Modified': 'آخر تعديل',
  'Created': 'تاريخ الإنشاء',
  'No tags': 'بلا وسوم',
  'Edit tags & note': 'تعديل الوسوم والملاحظة',
  'Note': 'ملاحظة',
  'Checksum (SHA-256)': 'بصمة التحقق (SHA-256)',
  'Compute checksum': 'حساب البصمة',
  'Computing…': 'جارٍ الحساب…',
  'File content unavailable': 'محتوى الملف غير متاح',
  'Could not compute checksum': 'تعذر حساب البصمة',
  'File is too large for inline text preview.': 'الملف كبير جداً للمعاينة النصية المضمنة.',
  'No inline preview available for this file type.': 'لا تتوفر معاينة مضمنة لهذا النوع من الملفات.',
  'Copying': 'جارٍ النسخ',
  'Folder options': 'خيارات المجلد',
  'Quick preview': 'معاينة سريعة',
  'Remove star': 'إزالة التمييز',
  'Star file': 'تمييز الملف',
  'Move to folder': 'نقل إلى مجلد',
  'Tags, label & note': 'الوسوم والتسمية والملاحظة',
  'Arrange earlier': 'تقديم الترتيب',
  'Arrange later': 'تأخير الترتيب',
  'Select multiple': 'تحديد متعدد',
  'Restore from Trash': 'استعادة من المهملات',
  'Delete permanently': 'حذف نهائي',
  'Move to Trash': 'نقل إلى المهملات',
  'Restored "{name}"': 'تمت استعادة "{name}"',
  'Upgrade to Pro': 'الترقية إلى Pro',
  'All premium features unlocked': 'كل ميزات Pro مفعّلة',
  'Batch rename, insights & themes': 'إعادة تسمية جماعية، إحصاءات ومظهر',
  'ACTIVE': 'مفعّل',
  'New Markdown note': 'ملاحظة Markdown جديدة',
  'Toggle light / dark theme': 'تبديل المظهر الفاتح / الداكن',
  'Switch to {mode} view': 'التبديل إلى عرض {mode}',
  'list': 'قائمة',
  'grid': 'شبكي',
  'Open local folder (desktop)': 'فتح مجلد محلي (حاسوب)',
  'Install Folio as an app': 'تثبيت Folio كتطبيق',
  'Batch rename selected files': 'إعادة تسمية الملفات المحددة',
  'Locked': 'مقفل',
  'Select files first, then run Batch rename.': 'حدّد ملفات أولاً ثم شغّل إعادة التسمية الجماعية.',
  'Manage Folio Pro & themes': 'إدارة Folio Pro والمظهر',
  'Upgrade to Folio Pro': 'الترقية إلى Folio Pro',
  'Batch rename': 'إعادة تسمية جماعية',
  'Imported {folders} folders and {files} files': 'تم استيراد {folders} مجلدات و{files} ملفات',
  'Failed to import backup': 'فشل استيراد النسخة الاحتياطية',
  'Android (Chrome / Edge / Brave)': 'أندرويد (Chrome / Edge / Brave)',
};

export const MESSAGES = { ar: AR, en: {} };

export function normalizeLang(lang) {
  return lang === 'en' ? 'en' : 'ar';
}

export function getLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved) return normalizeLang(saved);
  } catch {}
  return 'ar';
}

export function setLang(lang) {
  const next = normalizeLang(lang);
  try { localStorage.setItem(LANG_KEY, next); } catch {}
  return next;
}

export function getLocale() {
  return LOCALES[getLang()].locale;
}

export function applyDocumentLang(lang = getLang()) {
  const next = normalizeLang(lang);
  const meta = LOCALES[next];
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    document.documentElement.dir = meta.dir;
  }
  return next;
}

export function hasMessage(key, lang = 'ar') {
  return Boolean(MESSAGES[lang] && Object.prototype.hasOwnProperty.call(MESSAGES[lang], key));
}

export function t(key, vars = null) {
  const lang = getLang();
  const table = MESSAGES[lang] || MESSAGES.ar;
  let text = table[key];
  if (text === undefined) text = MESSAGES.en[key];
  if (text === undefined) text = key;
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  ));
}
