export type Lang = 'en' | 'ur';

export interface Translations {
  brand: string;
  navOverview: string;
  navSignUp: string;
  navLogin: string;
  navRemote: string;
  navSuite: string;
  navDashboard: string;
  serverConfig: string;
  langEnglish: string;
  langUrdu: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  suiteAndroidTitle: string;
  suiteAndroidDesc: string;
  suiteWebTitle: string;
  suiteWebDesc: string;
  suiteDesktopTitle: string;
  suiteDesktopDesc: string;
  signUpTitle: string;
  signUpSubtitle: string;
  usernameLabel: string;
  phoneLabel: string;
  cnicLabel: string;
  emailLabel: string;
  passwordLabel: string;
  pinLabel: string;
  confirmPinLabel: string;
  continueToBiometrics: string;
  faceStepTitle: string;
  fingerStepTitle: string;
  loginTitle: string;
  loginSubtitle: string;
  identifierLabel: string;
  findAccount: string;
  chooseOneBiometric: string;
  faceOption: string;
  fingerOption: string;
  remoteOption: string;
  enterPinTitle: string;
  forgotPin: string;
  resetPinTitle: string;
  cnicVerifyLabel: string;
  newPinLabel: string;
  confirmNewPinLabel: string;
  verifyAndUnlock: string;
  remoteTitle: string;
  remoteSubtitle: string;
  dashboardTitle: string;
  logout: string;
  livenessPrompts: {
    center: string;
    left: string;
    right: string;
    up: string;
    down: string;
    blink: string;
  };
  fingerPrompts: {
    rightFour: string;
    leftFour: string;
    rightThumb: string;
    leftThumb: string;
    fullHand: string;
  };
  distanceTooClose: string;
  distanceTooFar: string;
  distanceLocked: string;
  distanceNoHand: string;
  distanceBlurry: string;
}

export const translations: Record<Lang, Translations> = {
  en: {
    brand: 'BioVault',
    navOverview: 'Overview',
    navSignUp: 'Sign Up',
    navLogin: 'Login',
    navRemote: 'Remote PC',
    navSuite: 'Apps & Server',
    navDashboard: 'Dashboard',
    serverConfig: 'Server Settings',
    langEnglish: 'English',
    langUrdu: 'اردو',
    heroTitle: 'Cross-Platform Biometric Identity & Zero-Trust PIN Vault',
    heroSubtitle:
      'Enroll once with multi-pose Face Liveness and 0.00 distance-calibrated Finger biometrics. Authenticate seamlessly across Chrome Web, Native Kotlin Android, and Windows Desktop with Remote PC Unlock.',
    heroPrimaryCta: 'Create Biometric Account',
    heroSecondaryCta: 'Login with Biometrics',
    suiteAndroidTitle: 'Native Android App',
    suiteAndroidDesc: 'Kotlin + Jetpack Compose with CameraX, ML Kit liveness, Urdu/English voice prompts, and Termux LAN server link.',
    suiteWebTitle: 'Chrome Web Portal',
    suiteWebDesc: 'Real-time MediaPipe & canvas vision scanning with WebSocket remote unlock and Vercel 1-command hosting.',
    suiteDesktopTitle: 'Windows .exe & Local Server',
    suiteDesktopDesc: 'Installable Electron desktop software with full 5-finger hand scanning or mobile remote control when no camera is present.',
    signUpTitle: 'Create Biometric Account',
    signUpSubtitle: 'Enter verified personal details and a mandatory 6-digit PIN before enrolling your Face and Fingers.',
    usernameLabel: 'Username',
    phoneLabel: 'Phone Number',
    cnicLabel: 'National ID (CNIC)',
    emailLabel: 'Email (Optional)',
    passwordLabel: 'Password (Optional)',
    pinLabel: 'Set 6-Digit PIN',
    confirmPinLabel: 'Confirm 6-Digit PIN',
    continueToBiometrics: 'Continue to Face Verification',
    faceStepTitle: 'Face Liveness Verification',
    fingerStepTitle: 'Finger & Hand Distance Calibration',
    loginTitle: 'Biometric Sign In',
    loginSubtitle: 'Enter your Username, Phone, or CNIC, choose one biometric method, then verify your 6-digit PIN.',
    identifierLabel: 'Username, Phone Number, or CNIC',
    findAccount: 'Continue',
    chooseOneBiometric: 'Select One Verification Method',
    faceOption: 'Face Verification',
    fingerOption: 'Finger Verification',
    remoteOption: 'Verify via Mobile (No PC Camera)',
    enterPinTitle: 'Enter 6-Digit Security PIN',
    forgotPin: 'Forgot PIN? Verify with CNIC',
    resetPinTitle: 'CNIC-Locked PIN Recovery',
    cnicVerifyLabel: 'Registered 13-Digit CNIC Number',
    newPinLabel: 'New 6-Digit PIN',
    confirmNewPinLabel: 'Confirm New 6-Digit PIN',
    verifyAndUnlock: 'Verify PIN & Open Dashboard',
    remoteTitle: 'Remote Mobile-to-PC Verification',
    remoteSubtitle: 'No webcam on your desktop? Pair your phone using the live 6-digit code or QR to verify biometrics remotely.',
    dashboardTitle: 'Authenticated Identity Vault',
    logout: 'Sign Out',
    livenessPrompts: {
      center: 'Look straight into the camera frame',
      left: 'Turn your head slightly left',
      right: 'Turn your head slightly right',
      up: 'Tilt your chin slightly up',
      down: 'Tilt your chin slightly down',
      blink: 'Blink your eyes naturally',
    },
    fingerPrompts: {
      rightFour: 'Right Hand: Align 4 fingers inside the guide',
      leftFour: 'Left Hand: Align 4 fingers inside the guide',
      rightThumb: 'Right Thumb: Center thumb inside the guide',
      leftThumb: 'Left Thumb: Center thumb inside the guide',
      fullHand: 'Desktop Full Hand: Align all 5 fingers inside the guide',
    },
    distanceTooClose: 'Too Close — Move device back toward 0.00',
    distanceTooFar: 'Too Far — Move device closer toward 0.00',
    distanceLocked: 'Optimal Focus 0.00 — Capturing',
    distanceNoHand: 'Place fingers inside the anatomical frame',
    distanceBlurry: 'Hold steady for sharper focus',
  },
  ur: {
    brand: 'BioVault',
    navOverview: 'جائزہ',
    navSignUp: 'نیا اکاؤنٹ',
    navLogin: 'لاگ ان',
    navRemote: 'ریموٹ پی سی',
    navSuite: 'ایپس اور سرور',
    navDashboard: 'ڈیش بورڈ',
    serverConfig: 'سرور سیٹنگز',
    langEnglish: 'English',
    langUrdu: 'اردو',
    heroTitle: 'کراس پلیٹ فارم بائیومیٹرک شناخت اور 6 ہندسوں کا محفوظ والٹ',
    heroSubtitle:
      'ملٹی پوز چہرے کی تصدیق اور 0.00 فاصلہ میٹر کے ساتھ انگلیوں کا ڈیٹا ایک بار محفوظ کریں۔ کروم ویب سائٹ، اینڈرائڈ ایپ، اور ونڈوز کمپیوٹر سافٹ ویئر پر ریموٹ کنیکٹ کے ساتھ محفوظ لاگ ان کریں۔',
    heroPrimaryCta: 'نیا بائیومیٹرک اکاؤنٹ بنائیں',
    heroSecondaryCta: 'بائیومیٹرک لاگ ان کریں',
    suiteAndroidTitle: 'اصلی اینڈرائڈ ایپ (Kotlin)',
    suiteAndroidDesc: 'CameraX، ML Kit لائیونس، اردو/انگلش وائس گائیڈ، اور Termux لوکل سرور لنک کنیکٹ۔',
    suiteWebTitle: 'کروم ویب پورٹل',
    suiteWebDesc: 'براہِ راست کیمرہ فیس اور فنگر اسکیننگ، WebSocket ریموٹ ان لاک، اور Vercel لائیو ہوسٹنگ۔',
    suiteDesktopTitle: 'ونڈوز سافٹ ویئر (.exe) اور لوکل سرور',
    suiteDesktopDesc: 'کمپیوٹر انسٹالر سیٹ اپ، 5 انگلیوں کا ہینڈ فریم، اور بغیر کیمرے کے موبائل ریموٹ کنٹرول۔',
    signUpTitle: 'نیا بائیومیٹرک اکاؤنٹ بنائیں',
    signUpSubtitle: 'چہرے اور انگلیوں کی تصدیق سے پہلے اپنی درست معلومات اور 6 ہندسوں کا پن درج کریں۔',
    usernameLabel: 'یوزر نیم (Username)',
    phoneLabel: 'فون نمبر',
    cnicLabel: 'قومی شناختی کارڈ نمبر (CNIC)',
    emailLabel: 'ای میل (اختیاری)',
    passwordLabel: 'پاس ورڈ (اختیاری)',
    pinLabel: '6 ہندسوں کا پن (PIN) سیٹ کریں',
    confirmPinLabel: '6 ہندسوں کا پن دوبارہ لکھیں',
    continueToBiometrics: 'چہرے کی تصدیق کی طرف بڑھیں',
    faceStepTitle: 'چہرے کی لائیو تصدیق',
    fingerStepTitle: 'انگلیاں اور 0.00 فاصلہ کیلیبریشن',
    loginTitle: 'بائیومیٹرک لاگ ان',
    loginSubtitle: 'یوزر نیم، فون یا شناختی کارڈ لکھیں، ایک طریقہ منتخب کریں، اور پھر 6 ہندسوں کا پن درج کریں۔',
    identifierLabel: 'یوزر نیم، فون نمبر، یا CNIC نمبر',
    findAccount: 'آگے بڑھیں',
    chooseOneBiometric: 'صرف ایک تصدیقی طریقہ منتخب کریں',
    faceOption: 'چہرے کی تصدیق (Face)',
    fingerOption: 'انگلیوں کی تصدیق (Finger)',
    remoteOption: 'موبائل سے ریموٹ تصدیق (بغیر کیمرہ پی سی)',
    enterPinTitle: '6 ہندسوں کا سیکیورٹی پن درج کریں',
    forgotPin: 'پن بھول گئے؟ CNIC سے تبدیل کریں',
    resetPinTitle: 'CNIC سے محفوظ پن تبدیلی',
    cnicVerifyLabel: 'اکاؤنٹ کا اصلی 13 ہندسوں والا CNIC نمبر',
    newPinLabel: 'نیا 6 ہندسوں کا پن',
    confirmNewPinLabel: 'نئے پن کی تصدیق کریں',
    verifyAndUnlock: 'پن تصدیق کریں اور ڈیش بورڈ کھولیں',
    remoteTitle: 'موبائل سے کمپیوٹر ریموٹ ویریفکیشن',
    remoteSubtitle: 'اگر کمپیوٹر میں کیمرہ نہیں ہے تو موبائل ایپ سے 6 ہندسوں کا کوڈ ملا کر بائیومیٹرک لاگ ان مکمل کریں۔',
    dashboardTitle: 'تصدیق شدہ صارف ڈیش بورڈ',
    logout: 'لاگ آؤٹ',
    livenessPrompts: {
      center: 'براہِ کرم کیمرے کے سامنے سیدھا دیکھیں',
      left: 'اپنا چہرہ تھوڑا بائیں طرف موڑیں',
      right: 'اپنا چہرہ تھوڑا دائیں طرف موڑیں',
      up: 'اپنا چہرہ تھوڑا اوپر کی طرف کریں',
      down: 'اپنا چہرہ تھوڑا نیچے کی طرف کریں',
      blink: 'اپنی آنکھیں ایک بار جھپکیں',
    },
    fingerPrompts: {
      rightFour: 'سیدھا ہاتھ: 4 انگلیاں فریم کے اندر رکھیں',
      leftFour: 'الٹا ہاتھ: 4 انگلیاں فریم کے اندر رکھیں',
      rightThumb: 'سیدھے ہاتھ کا انگوٹھا فریم کے بیچ رکھیں',
      leftThumb: 'الٹے ہاتھ کا انگوٹھا فریم کے بیچ رکھیں',
      fullHand: 'کمپیوٹر پورا ہاتھ: پانچوں انگلیاں فریم میں رکھیں',
    },
    distanceTooClose: 'فون زیادہ قریب ہے (+) — تھوڑا پیچھے ہٹائیں',
    distanceTooFar: 'فون زیادہ دور ہے (-) — تھوڑا قریب لائیں',
    distanceLocked: 'فاصلہ بالکل درست 0.00 — کیپچر ہو رہا ہے',
    distanceNoHand: 'انگلیاں خاکے کے اندر رکھیں',
    distanceBlurry: 'ہاتھ ساکت رکھیں تاکہ تصویر صاف آئے',
  },
};
