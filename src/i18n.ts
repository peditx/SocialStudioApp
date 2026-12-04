import type { UILanguage } from './types';

export interface TranslationStrings {
  brandName: string;
  navImport: string;
  navAudio: string;
  navSubtitles: string;
  navExport: string;
  primaryExportCta: string;
  installApp: string;
  installIosTitle: string;
  installIosStep1: string;
  installIosStep2: string;
  close: string;
  offlineBanner: string;
  newVideo: string;
  dropTitle: string;
  dropSubtitle: string;
  chooseGallery: string;
  uploadingVideo: string;
  extractingNote: string;
  tabMedia: string;
  tabAudio: string;
  tabSubtitles: string;
  tabExport: string;
  videoTrimTitle: string;
  trimIn: string;
  trimOut: string;
  setInPlayhead: string;
  setOutPlayhead: string;
  resetTrim: string;
  loopTrim: string;
  separatedAudioTitle: string;
  downloadMp3: string;
  noAudioTrack: string;
  sourceLanguageHint: string;
  sourceHintPlaceholder: string;
  translationTone: string;
  toneNatural: string;
  toneFormal: string;
  toneConcise: string;
  analyzeBtn: string;
  analyzingBtn: string;
  detectedLang: string;
  speakers: string;
  mood: string;
  summaryLabel: string;
  subtitlesHeader: string;
  shiftAllLabel: string;
  addCueAtPlayhead: string;
  noSubtitlesYet: string;
  noSubtitlesHint: string;
  persianTextLabel: string;
  originalTextLabel: string;
  startLabel: string;
  endLabel: string;
  setStartHere: string;
  setEndHere: string;
  splitAtPlayhead: string;
  splitMidpoint: string;
  mergeNext: string;
  moveEarlier: string;
  moveLater: string;
  deleteCue: string;
  timelineHint: string;
  fontsSectionTitle: string;
  addFontBtn: string;
  uploadingFont: string;
  fontHint: string;
  fontSampleText: string;
  customTag: string;
  builtinTag: string;
  styleSectionTitle: string;
  fontSizeLabel: string;
  textColorLabel: string;
  outlineLabel: string;
  backdropLabel: string;
  backdropNone: string;
  backdropShadow: string;
  backdropBox: string;
  positionLabel: string;
  posBottom: string;
  posMiddle: string;
  posTop: string;
  marginVLabel: string;
  boldLabel: string;
  exportSectionTitle: string;
  formatLabel: string;
  hardcodeExportBtn: string;
  renderingVideo: string;
  exportComplete: string;
  downloadVideoBtn: string;
  downloadSrt: string;
  downloadAss: string;
  themeDark: string;
  themeLight: string;
  aiProvidersTitle: string;
  addProviderBtn: string;
  providerRoutingLabel: string;
  autoFallbackOption: string;
  providerNameLabel: string;
  providerKindLabel: string;
  kindGeminiCustom: string;
  kindOpenAIWhisper: string;
  kindOpenAIAudio: string;
  providerBaseUrlLabel: string;
  providerModelLabel: string;
  providerWhisperModelLabel: string;
  providerKeyLabel: string;
  saveProviderBtn: string;
  cancelBtn: string;
  testProviderBtn: string;
  providerPresetLabel: string;
  usedProviderLabel: string;
  navFrame: string;
  tabFrame: string;
  videoSizeTitle: string;
  aspectRatioLabel: string;
  ratioOriginal: string;
  fitModeLabel: string;
  fitContain: string;
  fitCover: string;
  fitStretch: string;
  resolutionLabel: string;
  resSource: string;
  customWidthLabel: string;
  customHeightLabel: string;
  rotationLabel: string;
  outputDimensionsLabel: string;
  manualSyncTitle: string;
  syncInBtn: string;
  syncOutNextBtn: string;
  playCueBtn: string;
  zoomLabel: string;
  activeCueLabel: string;
  dragSubtitleHint: string;
  watermarkTitle: string;
  uploadLogoBtn: string;
  uploadingLogo: string;
  enableWatermarkLabel: string;
  logoCornerLabel: string;
  cornerTopLeft: string;
  cornerTop: string;
  cornerTopRight: string;
  cornerLeft: string;
  cornerRight: string;
  cornerBottomLeft: string;
  cornerBottom: string;
  cornerBottomRight: string;
  cornerCustom: string;
  logoSizeLabel: string;
  logoOpacityLabel: string;
  logoHint: string;
  dragLogoHint: string;
  kindOpenAIChatNative: string;
  kindAnthropicNative: string;
  fetchModelsBtn: string;
  fetchingModels: string;
  navChat: string;
  tabChat: string;
  directorChatTitle: string;
  directorChatSubtitle: string;
  directorChatPlaceholder: string;
  sendPromptBtn: string;
  quickPromptsLabel: string;
  appliedChangesLabel: string;
  aboutBtnLabel: string;
  aboutTitle: string;
  appByLine: string;
  websiteLabel: string;
  githubRepoLabel: string;
  versionLabel: string;
  autoUpdateToggle: string;
  checkUpdatesBtn: string;
  checkingUpdates: string;
  updateAvailable: string;
  upToDate: string;
  repoPending: string;
  updateNowBtn: string;
  updatingNow: string;
  googleSignInTitle: string;
  googleSignInHint: string;
  signInWithGoogleBtn: string;
  signOutBtn: string;
  googleAccountOption: string;
  googleReauthHint: string;
  androidIconsTitle: string;
  darkVariantLabel: string;
  lightVariantLabel: string;
  monochromeVariantLabel: string;
  platformSafeZoneLabel: string;
  autoPlaceSafeBtn: string;
  platformStandard: string;
  platformReels: string;
  platformTikTok: string;
  platformShorts: string;
  platformIgFeed: string;
  platformYtLandscape: string;
  showSafeGuideLabel: string;
  bestCornerTag: string;
  lockedFullVideoHint: string;
  uiTopBar: string;
  uiActions: string;
  uiCaption: string;
  uiPlayerBar: string;
  activeModelLabel: string;
  filterModelsPlaceholder: string;
  refreshModelsBtn: string;
  noLogoUploadedPreviewHint: string;
}

export const translations: Record<UILanguage, TranslationStrings> = {
  en: {
    brandName: 'Social Studio',
    navImport: 'Import',
    navAudio: 'Audio',
    navSubtitles: 'Subtitles',
    navExport: 'Fonts & Export',
    primaryExportCta: 'Export Video',
    installApp: 'Install App',
    installIosTitle: 'Install on iPhone or iPad',
    installIosStep1: 'Tap the Share button in Safari.',
    installIosStep2: 'Scroll down and tap Add to Home Screen.',
    close: 'Close',
    offlineBanner: 'Offline mode — network actions paused until reconnected.',
    newVideo: 'Open Gallery',
    dropTitle: 'Select a video from your gallery',
    dropSubtitle: 'MP4, MKV, MOV, or WebM. Audio is separated automatically for Persian subtitle analysis and hardcoding.',
    chooseGallery: 'Choose Video from Gallery',
    uploadingVideo: 'Uploading & separating audio track...',
    extractingNote: 'Probing video streams and extracting high-clarity MP3 audio.',
    tabMedia: 'Video & Cut',
    tabAudio: 'Audio AI',
    tabSubtitles: 'Subtitles',
    tabExport: 'Fonts & Export',
    videoTrimTitle: 'Video Cut & Trim Range',
    trimIn: 'Cut Start (In)',
    trimOut: 'Cut End (Out)',
    setInPlayhead: 'Set In Here',
    setOutPlayhead: 'Set Out Here',
    resetTrim: 'Reset Cut',
    loopTrim: 'Preview Cut Range',
    separatedAudioTitle: 'Separated Audio Track',
    downloadMp3: 'Download MP3',
    noAudioTrack: 'No audio track detected in this video.',
    sourceLanguageHint: 'Spoken Language Hint (Optional)',
    sourceHintPlaceholder: 'Auto-detect (e.g. English, Arabic, Turkish)',
    translationTone: 'Persian Translation Tone',
    toneNatural: 'Natural',
    toneFormal: 'Formal',
    toneConcise: 'Concise',
    analyzeBtn: 'Analyze Audio & Generate Persian Subtitles',
    analyzingBtn: 'Analyzing speech & translating to Persian...',
    detectedLang: 'Detected Language',
    speakers: 'Speakers',
    mood: 'Tone & Clarity',
    summaryLabel: 'Audio Summary',
    subtitlesHeader: 'Subtitle Cues & Timing',
    shiftAllLabel: 'Shift All Timings',
    addCueAtPlayhead: 'Add Cue Here',
    noSubtitlesYet: 'No subtitle cues yet',
    noSubtitlesHint: 'Run Audio AI analysis or add a custom cue manually at the playhead.',
    persianTextLabel: 'Persian Subtitle (RTL)',
    originalTextLabel: 'Original Transcript',
    startLabel: 'Start',
    endLabel: 'End',
    setStartHere: 'Set Start',
    setEndHere: 'Set End',
    splitAtPlayhead: 'Split at Playhead',
    splitMidpoint: 'Split Cue',
    mergeNext: 'Merge Next',
    moveEarlier: 'Move -0.25s',
    moveLater: 'Move +0.25s',
    deleteCue: 'Delete',
    timelineHint: 'Drag blocks to move in time, or drag left/right edges to adjust timing.',
    fontsSectionTitle: 'Subtitle Fonts (All Formats)',
    addFontBtn: 'Add Font File',
    uploadingFont: 'Installing font...',
    fontHint: 'Supports TTF, OTF, WOFF, WOFF2, and TTC. Web fonts are converted automatically for video burn-in.',
    fontSampleText: 'سلام دنیا! این یک زیرنویس آزمایشی فارسی است.',
    customTag: 'Custom',
    builtinTag: 'Built-in',
    styleSectionTitle: 'Subtitle Appearance',
    fontSizeLabel: 'Font Size',
    textColorLabel: 'Text Color',
    outlineLabel: 'Outline Width',
    backdropLabel: 'Backdrop',
    backdropNone: 'Clean',
    backdropShadow: 'Shadow',
    backdropBox: 'Dark Box',
    positionLabel: 'Vertical Position',
    posBottom: 'Bottom',
    posMiddle: 'Middle',
    posTop: 'Top',
    marginVLabel: 'Edge Margin',
    boldLabel: 'Bold Weight',
    exportSectionTitle: 'Hardcode & Save Video',
    formatLabel: 'Container Format',
    hardcodeExportBtn: 'Hardcode Subtitles & Export',
    renderingVideo: 'Burning subtitles into video frames...',
    exportComplete: 'Hardcoded video ready to save',
    downloadVideoBtn: 'Save Video to Device',
    downloadSrt: 'Download SRT',
    downloadAss: 'Download ASS',
    themeDark: 'Dark',
    themeLight: 'Light',
    aiProvidersTitle: 'AI Subtitle Providers',
    addProviderBtn: 'Add AI Provider',
    providerRoutingLabel: 'Active AI Engine / Routing',
    autoFallbackOption: 'Auto-Fallback Chain (Priority Order)',
    providerNameLabel: 'Provider Label',
    providerKindLabel: 'API Protocol',
    kindGeminiCustom: 'Google Gemini API (Audio + Translation)',
    kindOpenAIWhisper: 'OpenAI / Groq / Compatible (Whisper + Chat)',
    kindOpenAIAudio: 'OpenAI-Compatible Audio Chat',
    providerBaseUrlLabel: 'Base URL',
    providerModelLabel: 'Chat / Gemini Model ID',
    providerWhisperModelLabel: 'Whisper Model ID',
    providerKeyLabel: 'API Key / Token',
    saveProviderBtn: 'Save Provider',
    cancelBtn: 'Cancel',
    testProviderBtn: 'Test',
    providerPresetLabel: 'Quick Preset',
    usedProviderLabel: 'Processed by',
    navFrame: 'Frame & Logo',
    tabFrame: 'Frame & Logo',
    videoSizeTitle: 'Video Size & Aspect Ratio',
    aspectRatioLabel: 'Aspect Ratio',
    ratioOriginal: 'Original',
    fitModeLabel: 'Framing Fit',
    fitContain: 'Fit (Matte)',
    fitCover: 'Fill (Crop)',
    fitStretch: 'Stretch',
    resolutionLabel: 'Export Resolution',
    resSource: 'Source',
    customWidthLabel: 'Width (px)',
    customHeightLabel: 'Height (px)',
    rotationLabel: 'Rotation',
    outputDimensionsLabel: 'Target Output',
    manualSyncTitle: 'Manual Dialogue Sync',
    syncInBtn: 'Sync Start to Now',
    syncOutNextBtn: 'Sync End & Next',
    playCueBtn: 'Play Cue',
    zoomLabel: 'Zoom',
    activeCueLabel: 'Active Cue',
    dragSubtitleHint: 'Drag subtitle vertically on the video, or drag blocks beneath the dialogue waveform.',
    watermarkTitle: 'PNG Logo Watermark',
    uploadLogoBtn: 'Upload PNG Logo',
    uploadingLogo: 'Uploading logo...',
    enableWatermarkLabel: 'Show Watermark on Video',
    logoCornerLabel: 'Logo Direction (User Choice)',
    cornerTopLeft: 'Top Left',
    cornerTop: 'Top',
    cornerTopRight: 'Top Right',
    cornerLeft: 'Left',
    cornerRight: 'Right',
    cornerBottomLeft: 'Bottom Left',
    cornerBottom: 'Bottom',
    cornerBottomRight: 'Bottom Right',
    cornerCustom: 'Custom (Dragged)',
    logoSizeLabel: 'Logo Size',
    logoOpacityLabel: 'Opacity',
    logoHint: 'Upload a transparent PNG logo, choose one of the 4 corners, resize it, or drag it anywhere on the video.',
    dragLogoHint: 'Drag logo to move position on video',
    kindOpenAIChatNative: 'OpenAI Native (/v1/chat — 9router, Bynara, GPT)',
    kindAnthropicNative: 'Anthropic Native (/v1/messages — Claude, 9router, Bynara)',
    fetchModelsBtn: 'Fetch Models',
    fetchingModels: 'Fetching...',
    navChat: 'AI Director',
    tabChat: 'AI Chat',
    directorChatTitle: 'AI Video & Logo Director',
    directorChatSubtitle: 'Describe changes to logo corner/size/opacity, video ratio, trim cut, or subtitles in natural language.',
    directorChatPlaceholder: 'e.g., Move logo to bottom-right at 22% size and 70% opacity, make video 9:16...',
    sendPromptBtn: 'Apply',
    quickPromptsLabel: 'Quick Commands',
    appliedChangesLabel: 'Applied edits',
    aboutBtnLabel: 'About · PeDitX',
    aboutTitle: 'About Social Studio',
    appByLine: 'App by PeDitX',
    websiteLabel: 'Official Website',
    githubRepoLabel: 'GitHub Repository',
    versionLabel: 'Version',
    autoUpdateToggle: 'Auto-check GitHub releases on startup',
    checkUpdatesBtn: 'Check Updates',
    checkingUpdates: 'Checking GitHub...',
    updateAvailable: 'New update available',
    upToDate: 'You are on the latest version',
    repoPending: 'GitHub repo awaiting first push',
    updateNowBtn: 'Update Now',
    updatingNow: 'Updating...',
    googleSignInTitle: 'Google Account (Native Google AI)',
    googleSignInHint: 'Sign in with your Google account to run Gemini AI translation & editing directly.',
    signInWithGoogleBtn: 'Sign in with Google',
    signOutBtn: 'Sign Out',
    googleAccountOption: 'Google Account (Native Sign-In)',
    googleReauthHint: 'Session refreshed — click Sign in with Google to authorize Gemini AI.',
    androidIconsTitle: 'Android App Icons (Dark · Light · Material You)',
    darkVariantLabel: 'Dark',
    lightVariantLabel: 'Light',
    monochromeVariantLabel: 'Themed',
    platformSafeZoneLabel: 'Platform Safe Zone',
    autoPlaceSafeBtn: 'Auto-Place',
    platformStandard: 'Clean',
    platformReels: 'IG Reels',
    platformTikTok: 'TikTok',
    platformShorts: 'YT Shorts',
    platformIgFeed: 'IG Feed',
    platformYtLandscape: 'YouTube 16:9',
    showSafeGuideLabel: 'Preview Safe-Zone Guide',
    bestCornerTag: 'Best',
    lockedFullVideoHint: 'Locked in your chosen direction for the full video',
    uiTopBar: 'Platform Header',
    uiActions: 'Like · Share UI',
    uiCaption: 'Caption & Audio',
    uiPlayerBar: 'Player Bar',
    activeModelLabel: 'Active Model',
    filterModelsPlaceholder: 'Search models...',
    refreshModelsBtn: 'Models',
    noLogoUploadedPreviewHint: 'Preview box active on video — upload your transparent PNG above whenever ready.',
  },
  fa: {
    brandName: 'Social Studio',
    navImport: 'ویدیو',
    navAudio: 'صدا و هوش مصنوعی',
    navSubtitles: 'زیرنویس',
    navExport: 'فونت و خروجی',
    primaryExportCta: 'خروجی ویدیو',
    installApp: 'نصب اپ',
    installIosTitle: 'نصب روی آیفون یا آیپد',
    installIosStep1: 'دکمه Share را در سافاری لمس کنید.',
    installIosStep2: 'به پایین اسکرول کرده و Add to Home Screen را بزنید.',
    close: 'بستن',
    offlineBanner: 'حالت آفلاین — دسترسی به اینترنت قطع است.',
    newVideo: 'انتخاب از گالری',
    dropTitle: 'انتخاب ویدیو از گالری دستگاه',
    dropSubtitle: 'پشتیبانی از MP4، MKV، MOV و WebM. صدا به‌صورت خودکار جدا و به فارسی ترجمه می‌شود.',
    chooseGallery: 'انتخاب ویدیو از گالری',
    uploadingVideo: 'در حال بارگذاری و جداسازی صدا...',
    extractingNote: 'بررسی مشخصات ویدیو و استخراج فایل صوتی MP3.',
    tabMedia: 'ویدیو و برش',
    tabAudio: 'تحلیل صدا',
    tabSubtitles: 'ویرایش زیرنویس',
    tabExport: 'فونت و ذخیره',
    videoTrimTitle: 'برش و محدوده زمانی ویدیو (Cut)',
    trimIn: 'شروع برش (In)',
    trimOut: 'پایان برش (Out)',
    setInPlayhead: 'تنظیم شروع اینجا',
    setOutPlayhead: 'تنظیم پایان اینجا',
    resetTrim: 'بازنشانی برش',
    loopTrim: 'پخش محدوده برش',
    separatedAudioTitle: 'فایل صوتی جداشده',
    downloadMp3: 'دانلود MP3',
    noAudioTrack: 'تراک صوتی در این ویدیو پیدا نشد.',
    sourceLanguageHint: 'زبان گفتار ویدیو (اختیاری)',
    sourceHintPlaceholder: 'تشخیص خودکار (مثلاً انگلیسی، عربی، ترکی)',
    translationTone: 'سبک ترجمه فارسی',
    toneNatural: 'روان و طبیعی',
    toneFormal: 'رسمی و کتابی',
    toneConcise: 'کوتاه و خلاصه',
    analyzeBtn: 'تحلیل صدا و ساخت زیرنویس فارسی',
    analyzingBtn: 'در حال تحلیل صدا و ترجمه به فارسی...',
    detectedLang: 'زبان تشخیص‌داده‌شده',
    speakers: 'تعداد گوینده',
    mood: 'لحن و کیفیت صدا',
    summaryLabel: 'خلاصه محتوای صوتی',
    subtitlesHeader: 'خطوط زیرنویس و زمان‌بندی',
    shiftAllLabel: 'جابه‌جایی کل زمان‌ها',
    addCueAtPlayhead: 'افزودن خط جدید',
    noSubtitlesYet: 'هنوز زیرنویسی ساخته نشده است',
    noSubtitlesHint: 'ابتدا تحلیل صدا را اجرا کنید یا یک زیرنویس دستی اضافه کنید.',
    persianTextLabel: 'متن زیرنویس فارسی',
    originalTextLabel: 'متن اصلی گفتار',
    startLabel: 'شروع',
    endLabel: 'پایان',
    setStartHere: 'شروع از اینجا',
    setEndHere: 'پایان اینجا',
    splitAtPlayhead: 'برش در مکان فعلی',
    splitMidpoint: 'دوقسمتی کردن',
    mergeNext: 'ادغام با بعدی',
    moveEarlier: 'جابه‌جایی -۰.۲۵ث',
    moveLater: 'جابه‌جایی +۰.۲۵ث',
    deleteCue: 'حذف',
    timelineHint: 'بلوک‌ها را برای جابه‌جایی بکشید یا لبه‌های چپ و راست را برای تغییر زمان تغییر دهید.',
    fontsSectionTitle: 'فونت‌های زیرنویس (همه فرمت‌ها)',
    addFontBtn: 'افزودن فونت دلخواه',
    uploadingFont: 'در حال نصب فونت...',
    fontHint: 'پشتیبانی از TTF، OTF، WOFF، WOFF2 و TTC. فونت‌های وب خودکار برای هاردساب تبدیل می‌شوند.',
    fontSampleText: 'سلام دنیا! این یک زیرنویس آزمایشی فارسی است.',
    customTag: 'سفارشی',
    builtinTag: 'پیش‌فرض',
    styleSectionTitle: 'ظاهر و استایل زیرنویس',
    fontSizeLabel: 'اندازه فونت',
    textColorLabel: 'رنگ متن',
    outlineLabel: 'ضخامت حاشیه',
    backdropLabel: 'پس‌زمینه',
    backdropNone: 'بدون کادر',
    backdropShadow: 'سایه',
    backdropBox: 'کادر تیره',
    positionLabel: 'موقعیت عمودی',
    posBottom: 'پایین',
    posMiddle: 'وسط',
    posTop: 'بالا',
    marginVLabel: 'فاصله از لبه',
    boldLabel: 'ضخیم (Bold)',
    exportSectionTitle: 'هاردکد زیرنویس و ذخیره ویدیو',
    formatLabel: 'فرمت خروجی',
    hardcodeExportBtn: 'چسباندن زیرنویس و ساخت ویدیو',
    renderingVideo: 'در حال رندر و حک دائمی زیرنویس روی ویدیو...',
    exportComplete: 'ویدیوی نهایی آماده ذخیره است',
    downloadVideoBtn: 'ذخیره ویدیو در دستگاه',
    downloadSrt: 'دانلود SRT',
    downloadAss: 'دانلود ASS',
    themeDark: 'تیره',
    themeLight: 'روشن',
    aiProvidersTitle: 'سرویس‌های هوش مصنوعی زیرنویس',
    addProviderBtn: 'افزودن API جدید',
    providerRoutingLabel: 'موتور هوش مصنوعی فعال',
    autoFallbackOption: 'چرخش خودکار و جایگزینی (به ترتیب اولویت)',
    providerNameLabel: 'نام سرویس‌دهنده',
    providerKindLabel: 'نوع API',
    kindGeminiCustom: 'گوگل جمینای (تحلیل صدا + ترجمه یکجا)',
    kindOpenAIWhisper: 'OpenAI / Groq / مشابه (Whisper + چت)',
    kindOpenAIAudio: 'چت صوتی سازگار با OpenAI',
    providerBaseUrlLabel: 'آدرس سرور (Base URL)',
    providerModelLabel: 'نام مدل (Model ID)',
    providerWhisperModelLabel: 'مدل Whisper (تبدیل صدا به متن)',
    providerKeyLabel: 'کلید API',
    saveProviderBtn: 'ذخیره سرویس',
    cancelBtn: 'انصراف',
    testProviderBtn: 'تست',
    providerPresetLabel: 'تنظیم آماده',
    usedProviderLabel: 'پردازش‌شده با',
    navFrame: 'ابعاد و لوگو',
    tabFrame: 'ابعاد و لوگو',
    videoSizeTitle: 'اندازه و نسبت تصویر ویدیو',
    aspectRatioLabel: 'نسبت تصویر',
    ratioOriginal: 'اصلی',
    fitModeLabel: 'حالت کادر',
    fitContain: 'جاگیری کامل',
    fitCover: 'پر کردن (برش)',
    fitStretch: 'کشیده',
    resolutionLabel: 'کیفیت خروجی',
    resSource: 'اصلی',
    customWidthLabel: 'عرض (px)',
    customHeightLabel: 'ارتفاع (px)',
    rotationLabel: 'چرخش',
    outputDimensionsLabel: 'ابعاد خروجی',
    manualSyncTitle: 'سینک دستی زیرنویس با دیالوگ',
    syncInBtn: 'تنظیم شروع به الان',
    syncOutNextBtn: 'تنظیم پایان و بعدی',
    playCueBtn: 'پخش این دیالوگ',
    zoomLabel: 'زوم',
    activeCueLabel: 'دیالوگ انتخابی',
    dragSubtitleHint: 'متن زیرنویس را روی ویدیو بالا/پایین بکشید یا بلوک‌ها را زیر موج صدا سینک کنید.',
    watermarkTitle: 'لوگوی واترمارک (PNG شفاف)',
    uploadLogoBtn: 'افزودن لوگوی PNG',
    uploadingLogo: 'در حال بارگذاری لوگو...',
    enableWatermarkLabel: 'نمایش واترمارک روی ویدیو',
    logoCornerLabel: 'انتخاب جهت لوگو (توسط شما)',
    cornerTopLeft: 'بالا چپ',
    cornerTop: 'بالا',
    cornerTopRight: 'بالا راست',
    cornerLeft: 'چپ',
    cornerRight: 'راست',
    cornerBottomLeft: 'پایین چپ',
    cornerBottom: 'پایین',
    cornerBottomRight: 'پایین راست',
    cornerCustom: 'دلخواه (جابه‌جاشده)',
    logoSizeLabel: 'اندازه لوگو',
    logoOpacityLabel: 'شفافیت',
    logoHint: 'لوگوی PNG شفاف اضافه کنید، یکی از ۴ گوشه را انتخاب کنید، اندازه‌اش را تنظیم کرده یا روی ویدیو بکشید.',
    dragLogoHint: 'لوگو را برای جابه‌جایی روی ویدیو بکشید',
    kindOpenAIChatNative: 'OpenAI بومی (9router، Bynara، GPT)',
    kindAnthropicNative: 'Anthropic بومی (/v1/messages — کلود، 9router، Bynara)',
    fetchModelsBtn: 'دریافت مدل‌ها',
    fetchingModels: 'در حال دریافت...',
    navChat: 'دستیار AI',
    tabChat: 'چت AI',
    directorChatTitle: 'دستیار هوشمند تغییر لوگو و ویدیو',
    directorChatSubtitle: 'تغییرات دلخواه جای لوگو، سایز، شفافیت، کادر ویدیو یا زیرنویس را به فارسی یا انگلیسی بنویسید.',
    directorChatPlaceholder: 'مثلاً: لوگو رو ببر پایین راست با سایز ۲۰٪ و شفافیت ۷۰٪، ویدیو رو ۹:۱۶ عمودی کن...',
    sendPromptBtn: 'اعمال',
    quickPromptsLabel: 'دستورهای آماده',
    appliedChangesLabel: 'تغییرات اعمال‌شده',
    aboutBtnLabel: 'درباره · PeDitX',
    aboutTitle: 'درباره Social Studio',
    appByLine: 'ساخته‌شده توسط PeDitX',
    websiteLabel: 'وب‌سایت رسمی',
    githubRepoLabel: 'مخزن گیت‌هاب',
    versionLabel: 'نسخه فعلی',
    autoUpdateToggle: 'بررسی خودکار آپدیت از گیت‌هاب هنگام ورود',
    checkUpdatesBtn: 'بررسی آپدیت',
    checkingUpdates: 'در حال بررسی گیت‌هاب...',
    updateAvailable: 'نسخه جدید منتشر شده است',
    upToDate: 'برنامه به‌روز است',
    repoPending: 'مخزن گیت‌هاب هنوز منتشر نشده است',
    updateNowBtn: 'آپدیت خودکار',
    updatingNow: 'در حال آپدیت...',
    googleSignInTitle: 'حساب گوگل (ورود بومی Google AI)',
    googleSignInHint: 'با حساب گوگل خود وارد شوید تا تحلیل و ترجمه مستقیم با اکانت شما انجام شود.',
    signInWithGoogleBtn: 'ورود با حساب گوگل (Sign in with Google)',
    signOutBtn: 'خروج از حساب',
    googleAccountOption: 'حساب گوگل من (Native Sign-In)',
    googleReauthHint: 'برای فعال‌سازی مجدد توکن، روی دکمه ورود با حساب گوگل بزنید.',
    androidIconsTitle: 'آیکون‌های مدرن اندروید (تیره · روشن · مونوکروم)',
    darkVariantLabel: 'نسخه تیره',
    lightVariantLabel: 'نسخه روشن',
    monochromeVariantLabel: 'متریال یو',
    platformSafeZoneLabel: 'محدوده امن پلتفرم',
    autoPlaceSafeBtn: 'تنظیم هوشمند',
    platformStandard: 'عادی',
    platformReels: 'ریلز اینستاگرام',
    platformTikTok: 'تیک‌تاک',
    platformShorts: 'یوتیوب شورتز',
    platformIgFeed: 'پست اینستاگرام',
    platformYtLandscape: 'یوتیوب افقی',
    showSafeGuideLabel: 'نمایش راهنمای پلتفرم',
    bestCornerTag: 'بهترین',
    lockedFullVideoHint: 'قفل‌شده در جهت انتخابی شما تا انتهای ویدیو',
    uiTopBar: 'نوار بالای پلتفرم',
    uiActions: 'دکمه‌های لایک و اشتراک',
    uiCaption: 'کپشن و نام کاربری',
    uiPlayerBar: 'نوار پخش ویدیو',
    activeModelLabel: 'مدل فعال انتخابی',
    filterModelsPlaceholder: 'جستجوی نام مدل...',
    refreshModelsBtn: 'مدل‌ها',
    noLogoUploadedPreviewHint: 'کادر پیش‌نمایش جای لوگو روی ویدیو فعال است — هر زمان فایل PNG خود را اضافه کنید در همین نقطه قرار می‌گیرد.',
  },
};
