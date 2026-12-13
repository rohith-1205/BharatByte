/**
 * Localized reply strings for BharatByte's voice engine in English, Tamil, and Hindi.
 * Native Tamil and Hindi strings should be reviewed by a native speaker.
 */
import type { Lang, LocalText, ScreenName } from "@/lib/types";
import type { SafetyReason } from "@/lib/safety";

export const MESSAGES = {
  familyTaughtTasksHeading: {
    en: "Tasks your family taught",
    ta: "உங்கள் குடும்பம் கற்றுக்கொடுத்த பணிகள்",
    hi: "आपके परिवार द्वारा सिखाए गए काम",
  },
  teachSpeakAppName: {
    en: "Speak app name",
    ta: "செயலி பெயரைச் சொல்லுங்கள்",
    hi: "ऐप का नाम बोलें",
  },
  teachSpeakTask: {
    en: "Speak task",
    ta: "செய்ய வேண்டியதைச் சொல்லுங்கள்",
    hi: "काम बोलें",
  },
  teachCredentialDisclosureBlocked: {
    en: "Step {step} asks someone to share an OTP or secret. Never share OTPs, PINs, passwords, or card details.",
    ta: "படி {step}: OTP அல்லது ரகசிய விவரத்தை யாரிடமாவது பகிரச் சொல்கிறது. OTP, PIN, கடவுச்சொல் அல்லது கார்டு விவரங்களைப் பகிராதீர்கள்.",
    hi: "चरण {step}: किसी से OTP या गोपनीय जानकारी साझा करने को कहता है। OTP, PIN, पासवर्ड या कार्ड की जानकारी साझा न करें।",
  },
  teachMoneyPressureBlocked: {
    en: "Step {step} includes urgent or threatening pressure to send money. Remove that instruction.",
    ta: "படி {step}: அவசரமாக அல்லது மிரட்டி பணம் அனுப்பச் சொல்கிறது. அந்த அறிவுறுத்தலை நீக்குங்கள்.",
    hi: "चरण {step}: तुरंत या धमकी देकर पैसे भेजने का दबाव है। यह निर्देश हटाएँ।",
  },
  retryLowConfidence: {
    en: "Sorry, I didn't catch that. Please say it again, a little closer to the phone.",
    ta: "மன்னிக்கவும், எனக்குச் சரியாகக் கேட்கவில்லை. போனுக்கு அருகில் நின்று மீண்டும் சொல்லுங்கள்.",
    hi: "माफ़ कीजिए, मैं ठीक से सुन नहीं पाया। कृपया फोन के थोड़ा पास आकर फिर से बोलें।",
  },
  safetyBase: {
    en: "Stop. Don't share your OTP or PIN with anyone. If you've already shared it or lost money, call 1930 to report it.",
    ta: "நிறுத்துங்கள். உங்கள் OTP அல்லது PIN ஐ யாரிடமும் பகிராதீர்கள். ஏற்கனவே பகிர்ந்திருந்தாலோ பணம் போயிருந்தாலோ, 1930 என்ற எண்ணுக்கு உடனே புகார் அளியுங்கள்.",
    hi: "रुकिए। अपना OTP या PIN किसी के साथ साझा न करें। अगर आपने पहले ही बता दिया है या पैसे कट गए हैं, तो रिपोर्ट करने के लिए 1930 पर कॉल करें।",
  },
  safetyExtraRemoteApp: {
    en: "Never install apps a caller asks you to.",
    ta: "போனில் பேசுபவர் சொல்லும் செயலிகளை ஒருபோதும் நிறுவாதீர்கள்.",
    hi: "कॉल करने वाले के कहने पर कोई भी ऐप कभी इंस्टॉल न करें।",
  },
  safetyExtraMoneyPressure: {
    en: "Real officials never ask for money on a call.",
    ta: "உண்மையான அதிகாரிகள் ஒருபோதும் போனில் பணம் கேட்க மாட்டார்கள்.",
    hi: "असली अधिकारी कभी भी फोन पर पैसे नहीं माँगते।",
  },
  successDone: {
    en: "Well done. You did it yourself.",
    ta: "அருமை. நீங்களே வெற்றிகரமாக முடித்துவிட்டீர்கள்.",
    hi: "शाबाश। आपने खुद यह काम पूरा कर लिया।",
  },
  stuckPrompt: {
    en: "What do you see on the screen now? Tell me the words on the buttons.",
    ta: "இப்போது திரையில் என்ன தெரிகிறது? பொத்தான்களில் உள்ள வார்த்தைகளைச் சொல்லுங்கள்.",
    hi: "अभी स्क्रीन पर क्या दिख रहा है? बटन पर लिखे शब्द मुझे बताएँ।",
  },
  handoffMessage: {
    en: "Let's ask your family for a quick hand. I can help you draft a WhatsApp message to send them.",
    ta: "குடும்பத்தினரின் உதவியைக் கேட்கலாம். அவர்களுக்கு அனுப்ப ஒரு WhatsApp செய்தி தயார் செய்ய உதவுகிறேன்.",
    hi: "चलिए परिवार से थोड़ी मदद लेते हैं। मैं उन्हें भेजने के लिए एक व्हाट्सऐप संदेश लिखने में मदद कर सकता हूँ।",
  },
  idleClarifyAll: {
    en: "I can help with Swiggy address, WhatsApp video call or booking an Uber. Which one?",
    ta: "Swiggy முகவரி மாற்றம், WhatsApp வீடியோ கால் அல்லது Uber புக் செய்ய உதவ முடியும். எது வேண்டும்?",
    hi: "मैं Swiggy पता बदलने, WhatsApp वीडियो कॉल या Uber बुक करने में मदद कर सकता हूँ। आपको क्या करना है?",
  },
  screenMismatchClarify: {
    en: "I couldn't match that screen yet. Can you read one or two button names at the top or bottom?",
    ta: "அந்தத் திரையை இன்னும் அடையாளம் காண முடியவில்லை. மேல் அல்லது கீழ் உள்ள ஒன்று அல்லது இரண்டு பொத்தான் பெயர்களைப் படிக்க முடியுமா?",
    hi: "मैं अभी वह स्क्रीन पहचान नहीं पाया। क्या आप ऊपर या नीचे लिखे एक-दो बटन के नाम पढ़ सकते हैं?",
  },
  screenMismatchHandoff: {
    en: "This screen looks quite different. Would you like to message your family on WhatsApp so they can help?",
    ta: "இந்தத் திரை மிகவும் வித்தியாசமாகத் தெரிகிறது. உங்கள் குடும்பத்தினருக்கு WhatsApp செய்தி அனுப்பி உதவி கேட்கலாமா?",
    hi: "यह स्क्रीन काफी अलग दिख रही है। क्या आप मदद के लिए अपने परिवार को व्हाट्सऐप संदेश भेजना चाहेंगे?",
  },
  exitTask: {
    en: "Okay, I've stopped. Tell me what you'd like to do next.",
    ta: "சரி, நிறுத்திவிட்டேன். அடுத்து என்ன செய்ய வேண்டும் என்று சொல்லுங்கள்.",
    hi: "ठीक है, मैंने रोक दिया। बताइए अब आप क्या करना चाहते हैं।",
  },
  tapCircledButton: {
    en: "Tap the circled button.",
    ta: "வட்டமிட்ட பொத்தானைத் தட்டுங்கள்.",
    hi: "गोले वाले बटन पर टैप करें।",
  },
  screenNotSureButton: {
    en: "I'm not sure which button. Tell me what you see.",
    ta: "எந்த பொத்தான் என்று உறுதியாகத் தெரியவில்லை. திரையில் என்ன தெரிகிறது என்று சொல்லுங்கள்.",
    hi: "मुझे पक्का नहीं दिख रहा कौन सा बटन है। बताइए स्क्रीन पर क्या दिख रहा है।",
  },
  screenRightScreen: {
    en: "You're on the right screen. Tap the circled button.",
    ta: "நீங்கள் சரியான திரையில் இருக்கிறீர்கள். வட்டமிட்ட பொத்தானைத் தட்டுங்கள்.",
    hi: "आप सही स्क्रीन पर हैं। गोले वाले बटन पर टैप करें।",
  },
  screenStepFinished: {
    en: "Well done, that step is finished.",
    ta: "அருமை, அந்த படி முடிந்தது.",
    hi: "शाबाश, वह चरण पूरा हो गया।",
  },
  screenDifferent: {
    en: "This looks like a different screen.",
    ta: "இது வேறு திரையாகத் தெரிகிறது.",
    hi: "यह कोई अलग स्क्रीन लग रही है।",
  },
  readingYourScreen: {
    en: "Reading your screen...",
    ta: "உங்கள் திரையைப் படிக்கிறேன்...",
    hi: "आपकी स्क्रीन पढ़ी जा रही है...",
  },
  whichTaskPrompt: {
    en: "Which task do you need help with?",
    ta: "எந்த வேலைக்கு உதவி வேண்டும்?",
    hi: "आपको किस काम में मदद चाहिए?",
  },
  connectedToFamily: {
    en: "You are connected to your family",
    ta: "நீங்கள் உங்கள் குடும்பத்துடன் இணைந்துவிட்டீர்கள்",
    hi: "आप अपने परिवार से जुड़ गए हैं",
  },
  tellMyFamilyBtn: {
    en: "Tell my family",
    ta: "குடும்பத்திற்குச் சொல்",
    hi: "परिवार को बताएँ",
  },
  familyHasBeenTold: {
    en: "Your family has been told.",
    ta: "உங்கள் குடும்பத்திற்குத் தெரிவிக்கப்பட்டுவிட்டது.",
    hi: "आपके परिवार को बता दिया गया है।",
  },
  sendToMyFamilyBtn: {
    en: "Send to my family",
    ta: "குடும்பத்திற்கு அனுப்பு",
    hi: "परिवार को भेजें",
  },
  alsoSendOnWhatsApp: {
    en: "Also send on WhatsApp",
    ta: "WhatsApp-லும் அனுப்பவும்",
    hi: "WhatsApp पर भी भेजें",
  },
  unknownTask: {
    en: "I can help with these:",
    ta: "இவற்றில் உதவ முடியும்:",
    hi: "मैं इनमें मदद कर सकता हूँ:",
  },
  // --- "Ask my family to teach me" (unknown task, paired phones only) ---
  askFamilyToTeachBtn: {
    en: "Ask my family to teach me",
    ta: "எனக்குக் கற்றுத்தர குடும்பத்திடம் கேள்",
    hi: "परिवार से कहें मुझे सिखाएँ",
  },
  teachPreviewIntro: {
    en: "I'll send your family:",
    ta: "உங்கள் குடும்பத்திற்கு இதை அனுப்புவேன்:",
    hi: "मैं आपके परिवार को यह भेजूँगा:",
  },
  teachSendBtn: {
    en: "Send",
    ta: "அனுப்பு",
    hi: "भेजें",
  },
  teachCancelBtn: {
    en: "Cancel",
    ta: "வேண்டாம்",
    hi: "रद्द करें",
  },
  teachSending: {
    en: "Sending...",
    ta: "அனுப்புகிறேன்...",
    hi: "भेज रहा हूँ...",
  },
  teachRequestSent: {
    en: "I've asked your family. When they teach me, it will appear here.",
    ta: "உங்கள் குடும்பத்திடம் கேட்டுவிட்டேன். அவர்கள் கற்றுத்தந்ததும், அது இங்கே தெரியும்.",
    hi: "मैंने आपके परिवार से कह दिया है। जब वे मुझे सिखाएँगे, तो यह यहाँ दिखेगा।",
  },
  // --- Reliability: slow networks, offline, failed alerts, crashes ---
  connectingSlow: {
    en: "Connecting... this can take a few seconds",
    ta: "இணைக்கிறேன்... இதற்குச் சில விநாடிகள் ஆகலாம்",
    hi: "जुड़ रहा है... इसमें कुछ सेकंड लग सकते हैं",
  },
  offlineBanner: {
    en: "You're offline. Your guides still work; family features need internet.",
    ta: "இணையம் இல்லை. உங்கள் வழிகாட்டிகள் வேலை செய்யும்; குடும்ப வசதிகளுக்கு இணையம் தேவை.",
    hi: "आप ऑफ़लाइन हैं। आपकी गाइड अब भी काम करेंगी; परिवार वाली सुविधाओं के लिए इंटरनेट चाहिए।",
  },
  couldNotReachFamily: {
    en: "Couldn't reach your family.",
    ta: "உங்கள் குடும்பத்தைத் தொடர்பு கொள்ள முடியவில்லை.",
    hi: "आपके परिवार तक संदेश नहीं पहुँचा।",
  },
  tryAgainBtn: {
    en: "Try again",
    ta: "மீண்டும் முயற்சி",
    hi: "फिर से कोशिश करें",
  },
  sendOnWhatsAppBtn: {
    en: "Send on WhatsApp",
    ta: "WhatsApp-ல் அனுப்பு",
    hi: "WhatsApp पर भेजें",
  },
  somethingWentWrong: {
    en: "Something went wrong — tap to go home.",
    ta: "ஏதோ தவறு நடந்துவிட்டது — முகப்புக்குத் தட்டுங்கள்.",
    hi: "कुछ गड़बड़ हो गई — होम पर जाने के लिए दबाएँ।",
  },
  pageNotFound: {
    en: "We couldn't find that page. Let's go back.",
    ta: "அந்தப் பக்கம் கிடைக்கவில்லை. திரும்பிச் செல்வோம்.",
    hi: "वह पेज नहीं मिला। चलिए वापस चलते हैं।",
  },
  backToHomeBtn: {
    en: "Back to home",
    ta: "முகப்புக்குத் திரும்பு",
    hi: "होम पर वापस जाएँ",
  },
  availableTasks: {
    en: "I can help with these:",
    ta: "இவற்றில் நான் உதவ முடியும்:",
    hi: "मैं इन कामों में मदद कर सकता हूँ:",
  },
  askAboutScreenTitle: {
    en: "Ask about this screen",
    ta: "இந்தத் திரையைப் பற்றிக் கேளுங்கள்",
    hi: "इस स्क्रीन के बारे में पूछें",
  },
  askAboutScreenVoicePrompt: {
    en: "What are you trying to do on this screen? Tap the mic and tell me.",
    ta: "இந்தத் திரையில் என்ன செய்ய விரும்புகிறீர்கள்? மைக்கைத் தட்டிச் சொல்லுங்கள்.",
    hi: "आप इस स्क्रीन पर क्या करना चाहते हैं? माइक दबाकर मुझे बताइए।",
  },
  askAboutScreenMicLabel: {
    en: "Tap the mic to ask",
    ta: "கேட்க மைக்கைத் தட்டவும்",
    hi: "पूछने के लिए माइक दबाएँ",
  },
  listeningSpeakNow: {
    en: "Listening... speak now",
    ta: "கேட்கிறேன்... இப்போது பேசுங்கள்",
    hi: "सुन रहा हूँ... अब बोलिए",
  },
  processingLabel: { en: "Getting your reply ready", ta: "உங்கள் பதிலைத் தயாரிக்கிறேன்", hi: "आपका जवाब तैयार कर रहा हूँ" },
  typeInsteadBtn: {
    en: "Type instead",
    ta: "பதிலாக தட்டச்சு செய்க",
    hi: "बोलने के बजाय लिखें",
  },
  typeInsteadPlaceholder: {
    en: "Type what you want to do here",
    ta: "நீங்கள் செய்ய விரும்புவதை இங்கே தட்டச்சு செய்க",
    hi: "आप यहाँ क्या करना चाहते हैं लिखें",
  },
  useQuestionBtn: {
    en: "OK",
    ta: "சரி",
    hi: "ठीक है",
  },
  askAiBtn: {
    en: "Ask BharatByte AI",
    ta: "BharatByte AI-இடம் கேளுங்கள்",
    hi: "BharatByte AI से पूछें",
  },
  askFamilyBtn: {
    en: "Ask my family",
    ta: "குடும்பத்தாரிடம் கேள்",
    hi: "परिवार से पूछें",
  },
  askAiPreviewIntro: {
    en: "I'll send your question and the words on your screen. Not the picture.",
    ta: "உங்கள் கேள்வியையும் திரையில் உள்ள சொற்களையும் மட்டுமே அனுப்புவேன். படத்தை அனுப்ப மாட்டேன்.",
    hi: "मैं आपका सवाल और स्क्रीन के शब्द भेजूँगा। तस्वीर नहीं भेजूँगा।",
  },
  sendWordsLabel: {
    en: "WORDS ON SCREEN",
    ta: "திரையில் உள்ள வரிகள்",
    hi: "स्क्रीन पर पंक्तियाँ",
  },
  zoneTop: {
    en: "Top",
    ta: "மேல்",
    hi: "ऊपर",
  },
  zoneMiddle: {
    en: "Middle",
    ta: "நடு",
    hi: "बीच",
  },
  zoneBottom: {
    en: "Bottom",
    ta: "கீழ்",
    hi: "नीचे",
  },
  aiHelpUnavailable: {
    en: "AI help is not available right now.",
    ta: "AI உதவி இப்போது கிடைக்கவில்லை.",
    hi: "AI मदद अभी उपलब्ध नहीं है।",
  },
  connectFamilyFirst: {
    en: "Connect your family first",
    ta: "முதலில் உங்கள் குடும்பத்தை இணையுங்கள்",
    hi: "पहले अपने परिवार को जोड़ें",
  },
  paymentButtonWarning: {
    en: "This is the payment button. Check the amount. If anyone asked you to pay, ask your family first.",
    ta: "இது பணம் செலுத்தும் பட்டன். தொகையைச் சரிபாருங்கள். யாராவது பணம் கட்டச் சொன்னால், முதலில் குடும்பத்திடம் கேளுங்கள்.",
    hi: "यह भुगतान का बटन है। रकम जाँच लीजिए। अगर किसी ने पैसे भेजने को कहा है, तो पहले परिवार से पूछिए।",
  },
  aiSuggestionLabel: {
    en: "AI suggestion",
    ta: "AI பரிந்துரை",
    hi: "AI सुझाव",
  },
  homeAskAiBtn: { en: "Ask BharatByte AI", ta: "BharatByte AI-யிடம் கேளுங்கள்", hi: "BharatByte AI से पूछें" },
  homeAiPreviewTitle: { en: "Review your question", ta: "உங்கள் கேள்வியைப் பாருங்கள்", hi: "अपना सवाल जाँचें" },
  homeAiPreviewPrivacy: { en: "Only this question will be sent. Not your name, contacts or screen.", ta: "இந்தக் கேள்வி மட்டும் அனுப்பப்படும். உங்கள் பெயர், தொடர்புகள் அல்லது திரை அனுப்பப்படாது.", hi: "सिर्फ़ यही सवाल भेजा जाएगा। आपका नाम, संपर्क या स्क्रीन नहीं।" },
  homeAiFollowupPrivacy: { en: "This question and up to 3 earlier question-and-answer pairs will be sent as text. Not your name, contacts or screen.", ta: "இந்தக் கேள்வியும் முந்தைய 3 கேள்வி-பதில் ஜோடிகளும் உரையாக அனுப்பப்படும். உங்கள் பெயர், தொடர்புகள் அல்லது திரை அனுப்பப்படாது.", hi: "यह सवाल और पहले के 3 सवाल-जवाब जोड़े टेक्स्ट में भेजे जाएँगे। आपका नाम, संपर्क या स्क्रीन नहीं।" },
  homeAiSendBtn: { en: "Send", ta: "அனுப்பு", hi: "भेजें" },
  homeAiEditBtn: { en: "Edit", ta: "திருத்து", hi: "बदलें" },
  homeAiCancelBtn: { en: "Cancel", ta: "வேண்டாம்", hi: "रद्द करें" },
  homeAiSending: { en: "Sending", ta: "அனுப்புகிறது", hi: "भेज रहे हैं" },
  homeAiAnswerReady: { en: "Answer ready", ta: "பதில் தயார்", hi: "जवाब तैयार" },
  homeAiPrivacyReceipt: { en: "For this answer, the redacted question and up to 3 earlier question-and-answer pairs were sent as text when you tapped Ask BharatByte AI. No name, contacts or screen were sent.", ta: "இந்தப் பதிலுக்காக, BharatByte AI-யிடம் கேளுங்கள் என்பதைத் தட்டியபோது மறைக்கப்பட்ட கேள்வியும் முந்தைய 3 கேள்வி-பதில் ஜோடிகளும் உரையாக அனுப்பப்பட்டன. பெயர், தொடர்புகள், திரை அனுப்பப்படவில்லை.", hi: "इस जवाब के लिए BharatByte AI से पूछें दबाने पर छिपाया गया सवाल और पहले के 3 सवाल-जवाब जोड़े टेक्स्ट में भेजे गए। नाम, संपर्क या स्क्रीन नहीं भेजे गए।" },
  homeAiAskAnother: { en: "Ask another question", ta: "இன்னொரு கேள்வி கேளுங்கள்", hi: "एक और सवाल पूछें" },
  homeAiStartGuide: { en: "Start the guide", ta: "வழிகாட்டியைத் தொடங்கு", hi: "गाइड शुरू करें" },
  homeAiClose: { en: "I'm done", ta: "முடிந்தது", hi: "मेरा हो गया" },
  homeAiLiveInfoLimit: { en: "I can't check live weather, news, prices or schedules. Please check a trusted source.", ta: "இப்போதைய வானிலை, செய்திகள், விலைகள் அல்லது நேரங்களை என்னால் சரிபார்க்க முடியாது. நம்பகமான மூலத்தில் பாருங்கள்.", hi: "मैं अभी का मौसम, खबरें, कीमतें या समय नहीं देख सकता। कृपया किसी भरोसेमंद स्रोत से जाँचें।" },
  homeAiDecisionLimit: { en: "I can share general information, but I can't make medical, legal or money decisions for you. Please ask a trusted person or qualified professional.", ta: "பொதுவான தகவலைச் சொல்ல முடியும். ஆனால் மருத்துவம், சட்டம் அல்லது பணம் பற்றிய முடிவை உங்களுக்காக எடுக்க முடியாது. நம்பகமானவர் அல்லது தகுதியான நிபுணரிடம் கேளுங்கள்.", hi: "मैं सामान्य जानकारी दे सकता हूँ, लेकिन चिकित्सा, कानूनी या पैसों का फैसला आपके लिए नहीं कर सकता। किसी भरोसेमंद व्यक्ति या योग्य विशेषज्ञ से पूछें।" },
  homeAiPaymentLimit: { en: "I can’t guide a payment or money transfer. Use the official service and ask someone you trust if you’re unsure.", ta: "பணம் செலுத்தவோ பணம் அனுப்பவோ வழிகாட்ட முடியாது. அதிகாரப்பூர்வ சேவையைப் பயன்படுத்துங்கள்; சந்தேகம் இருந்தால் நம்பகமான ஒருவரிடம் கேளுங்கள்.", hi: "मैं भुगतान या पैसे भेजने के निर्देश नहीं दे सकता। आधिकारिक सेवा का उपयोग करें और संदेह हो तो किसी भरोसेमंद व्यक्ति से पूछें।" },
  homeAiHistoryIncluded: { en: "Earlier question-and-answer pairs included: {count}.", ta: "முந்தைய கேள்வி-பதில் ஜோடிகள்: {count}.", hi: "शामिल पहले के सवाल-जवाब जोड़े: {count}." },
  homeAiFollowupContext: { en: "Your first question: {question}", ta: "உங்கள் முதல் கேள்வி: {question}", hi: "आपका पहला सवाल: {question}" },
  homeAiProofMode: { en: "Proof mode: {count} earlier pairs, 0 images", ta: "சரிபார்ப்பு: {count} முந்தைய ஜோடிகள், 0 படங்கள்", hi: "प्रूफ़ मोड: {count} पहले के जोड़े, 0 तस्वीरें" },
  homeAiUnavailable: { en: "AI help is not available right now. You can choose a guide or ask your family.", ta: "AI உதவி இப்போது கிடைக்கவில்லை. ஒரு வழிகாட்டியைத் தேர்ந்தெடுக்கவும் அல்லது குடும்பத்திடம் கேளுங்கள்.", hi: "AI मदद अभी उपलब्ध नहीं है। कोई गाइड चुनें या परिवार से पूछें।" },
  aiUnavailableNote: {
    en: "AI helper is off right now. Use a guide or ask your family.",
    ta: "AI உதவி இப்போது இல்லை. வழிகாட்டியைப் பார்க்கவும் அல்லது குடும்பத்திடம் கேளுங்கள்.",
    hi: "AI मदद अभी उपलब्ध नहीं है। आप गाइड देख सकते हैं या परिवार से पूछ सकते हैं।",
  },
  basicVoiceBadge: {
    en: "Basic voice",
    ta: "சாதாரண குரல்",
    hi: "सामान्य आवाज़",
  },
  scopeReply: {
    en: "I help you use your phone safely. Pick a task below or tap Show my screen.",
    ta: "உங்கள் போனைப் பாதுகாப்பாகப் பயன்படுத்த உதவுகிறேன். கீழே உள்ள வேலையைத் தேர்ந்தெடுக்கவும் அல்லது 'Show my screen' ஐத் தட்டவும்.",
    hi: "मैं आपको आपका फोन सुरक्षित तरीके से चलाने में मदद करता हूँ। नीचे से कोई काम चुनें या 'Show my screen' दबाएँ।",
  },
  unsupportedLanguageReply: {
    en: "I speak Tamil, Hindi and English today.",
    ta: "I speak Tamil, Hindi and English today.",
    hi: "I speak Tamil, Hindi and English today.",
  },
  orChooseTaskPrompt: {
    en: "Or pick a guide:",
    ta: "அல்லது ஒரு வழிகாட்டியைத் தேர்ந்தெடுக்கவும்:",
    hi: "या कोई गाइड चुनें:",
  },
  startGuideBtn: {
    en: "Start",
    ta: "தொடங்கு",
    hi: "शुरू करें",
  },
  screenWordsNone: {
    en: "(no words read)",
    ta: "(சொற்கள் எதுவும் கிடைக்கவில்லை)",
    hi: "(कोई शब्द नहीं पढ़े गए)",
  },
  cannotHearMic: {
    en: "I didn't hear anything. Please tap the mic and speak clearly.",
    ta: "எதுவும் கேட்கவில்லை. மைக்கைத் தட்டி தெளிவாகப் பேசுங்கள்.",
    hi: "कुछ सुनाई नहीं दिया। कृपया माइक दबाकर साफ़ बोलिए।",
  },
  speechRetryNotice: {
    en: "Please say that once more.",
    ta: "தயவுசெய்து மீண்டும் ஒருமுறை சொல்லுங்கள்.",
    hi: "कृपया एक बार फिर बोलिए।",
  },
  speakInLabel: { en: "Speak in:", ta: "இந்த மொழியில் பேசுங்கள்:", hi: "इस भाषा में बोलें:" },
  speechLanguageEnglish: { en: "English", ta: "English", hi: "English" },
  speechLanguageTamil: { en: "தமிழ்", ta: "தமிழ்", hi: "தமிழ்" },
  speechLanguageHindi: { en: "हिन्दी", ta: "हिन्दी", hi: "हिन्दी" },
  tellWhatYouSeeBtn: {
    en: "Tell me what you see",
    ta: "திரையில் என்ன தெரிகிறது என்று சொல்",
    hi: "स्क्रीन पर क्या दिख रहा है बताओ",
  },
  teachNotConnectedError: {
    en: "This phone is not connected to your family. Connect again.",
    ta: "இந்த போன் உங்கள் குடும்பத்துடன் இணைக்கப்படவில்லை. மீண்டும் இணையுங்கள்.",
    hi: "यह फोन आपके परिवार से जुड़ा नहीं है। फिर से जुड़ें।",
  },
  connectAgainBtn: {
    en: "Connect again",
    ta: "மீண்டும் இணைக்கவும்",
    hi: "फिर से जुड़ें",
  },
  teachBadRequestError: {
    en: "I couldn't send that message. Try saying it in a shorter way.",
    ta: "அந்தச் செய்தியை அனுப்ப முடியவில்லை. சிறியதாகச் சொல்லிப் பாருங்கள்.",
    hi: "यह संदेश नहीं भेजा जा सका। थोड़ा छोटा बोलकर कोशिश करें।",
  },
  closeBtn: {
    en: "Close",
    ta: "மூடு",
    hi: "बंद करें",
  },
  imDoneBtn: {
    en: "I'm done",
    ta: "முடிந்தது",
    hi: "हो गया",
  },
  screenHelpClosed: {
    en: "Okay. Tap Show my screen whenever you need me.",
    ta: "சரி. தேவைப்படும்போது 'Show my screen' ஐத் தட்டுங்கள்.",
    hi: "ठीक है। जब भी ज़रूरत हो, 'Show my screen' दबाइए।",
  },
  myFamilyTitle: {
    en: "My family",
    ta: "என் குடும்பம்",
    hi: "मेरा परिवार",
  },
  connectedSincePrefix: {
    en: "Connected since",
    ta: "இணைந்த தேதி:",
    hi: "जुड़ने की तारीख:",
  },
  callBtn: {
    en: "Call",
    ta: "அழை",
    hi: "कॉल करें",
  },
  whatsappBtn: {
    en: "WhatsApp",
    ta: "WhatsApp",
    hi: "WhatsApp",
  },
  callUnknownContactPrompt: {
    en: "Who would you like to call? Tap a person below.",
    ta: "யாரை அழைக்க வேண்டும்? கீழே உள்ள நபரைத் தட்டுங்கள்.",
    hi: "आप किसे कॉल करना चाहते हैं? नीचे दिए गए व्यक्ति को दबाएँ।",
  },
  noFamilyContactsYet: {
    en: "Your family hasn't added any phone numbers yet.",
    ta: "உங்கள் குடும்பத்தார் இன்னும் எந்த எண்ணையும் சேர்க்கவில்லை.",
    hi: "आपके परिवार ने अभी कोई फ़ोन नंबर नहीं जोड़ा है।",
  },
  familyManagesContactsNote: {
    en: "Your family manages these",
    ta: "இவற்றை உங்கள் குடும்பத்தார் நிர்வகிக்கிறார்கள்",
    hi: "इन्हें आपका परिवार संभालता है",
  },
  notConnectedTitle: {
    en: "Not connected to your family",
    ta: "உங்கள் குடும்பத்துடன் இணைக்கப்படவில்லை",
    hi: "अपने परिवार से जुड़े नहीं हैं",
  },
  notConnectedBody: {
    en: "Connect with your family's 3-word code to get guides and one-tap help.",
    ta: "வழிகாட்டிகளையும் உடனடி உதவியையும் பெற உங்கள் குடும்பத்தின் 3 வார்த்தை குறியீட்டுடன் இணையுங்கள்.",
    hi: "गाइड और तुरंत मदद पाने के लिए अपने परिवार के 3 शब्दों के कोड से जुड़ें।",
  },
  connectBtn: {
    en: "Connect",
    ta: "இணைக்கவும்",
    hi: "जुड़ें",
  },
  notConnectedStatusPill: {
    en: "Not connected",
    ta: "இணைப்பு இல்லை",
    hi: "जुड़े नहीं हैं",
  },
  connectedStatusPill: {
    en: "Connected",
    ta: "இணைக்கப்பட்டது",
    hi: "जुड़े हुए हैं",
  },
  noLongerConnectedSpoken: {
    en: "You are no longer connected to your family. Ask them for a new code to connect again.",
    ta: "நீங்கள் இப்போது குடும்பத்துடன் இணைக்கப்படவில்லை. மீண்டும் இணைக்க அவர்களிடம் புதிய குறியீட்டைக் கேளுங்கள்.",
    hi: "अब आप अपने परिवार से जुड़े नहीं हैं। दोबारा जुड़ने के लिए उनसे नया कोड माँगिए।",
  },
  disconnectFromFamilyBtn: {
    en: "Disconnect from family",
    ta: "குடும்ப இணைப்பைத் துண்டிக்கவும்",
    hi: "परिवार से कनेक्शन हटाएँ",
  },
  disconnectConfirmTitle: {
    en: "Disconnect from family?",
    ta: "குடும்ப இணைப்பைத் துண்டிக்கவா?",
    hi: "परिवार से कनेक्शन हटाएँ?",
  },
  disconnectConfirmBody: {
    en: "Your phone will stop getting guides and help from your family until you connect again with a new code.",
    ta: "புதிய குறியீட்டுடன் மீண்டும் இணையும் வரை உங்கள் குடும்பத்தின் வழிகாட்டிகளும் உதவியும் இந்த போனுக்கு வராது.",
    hi: "जब तक आप नए कोड से फिर नहीं जुड़ते, इस फोन को परिवार से गाइड और मदद नहीं मिलेंगी।",
  },
  disconnectConfirmBtn: {
    en: "Yes, disconnect",
    ta: "ஆம், துண்டிக்கவும்",
    hi: "हाँ, हटाएँ",
  },
  cancelBtn: {
    en: "Cancel",
    ta: "ரத்து செய்",
    hi: "रद्द करें",
  },
  disconnectingBtn: {
    en: "Disconnecting...",
    ta: "துண்டிக்கிறது...",
    hi: "हटाया जा रहा है...",
  },
  connectErrorAlreadyUsed: {
    en: "This code was already used. Ask your family for a new code.",
    ta: "இந்த குறியீடு ஏற்கனவே பயன்படுத்தப்பட்டுவிட்டது. உங்கள் குடும்பத்திடம் புதிய குறியீட்டைக் கேளுங்கள்.",
    hi: "यह कोड पहले ही इस्तेमाल हो चुका है। अपने परिवार से नया कोड माँगें।",
  },
  connectErrorExpired: {
    en: "This code has expired. Ask your family to make a new one.",
    ta: "இந்த குறியீடு காலாவதியாகிவிட்டது. புதிய குறியீடு உருவாக்க உங்கள் குடும்பத்திடம் கேளுங்கள்.",
    hi: "यह कोड समाप्त हो गया है। अपने परिवार से नया कोड बनाने के लिए कहें।",
  },
  connectErrorBadCode: {
    en: "That code didn't work. Please check the three words.",
    ta: "அந்த குறியீடு வேலை செய்யவில்லை. மூன்று வார்த்தைகளையும் சரிபார்க்கவும்.",
    hi: "वह कोड काम नहीं किया। कृपया तीनों शब्द जाँच लें।",
  },
  connectErrorRateLimited: {
    en: "Please wait a minute and try again.",
    ta: "ஒரு நிமிடம் காத்திருந்து மீண்டும் முயற்சிக்கவும்.",
    hi: "कृपया एक मिनट रुककर फिर कोशिश करें।",
  },
  connectErrorNotConfigured: {
    en: "Family features need the database. They are not switched on here.",
    ta: "குடும்ப இணைப்புக்கு தரவுத்தளம் தேவை. அது இப்போது இயக்கப்படவில்லை.",
    hi: "परिवार सुविधा के लिए डेटाबेस चाहिए। यह अभी चालू नहीं है।",
  },
  connectHelpUnpaired: {
    en: "You are not connected to your family yet. Tap Connect and enter their 3-word code.",
    ta: "நீங்கள் இன்னும் உங்கள் குடும்பத்துடன் இணையவில்லை. Connect-ஐத் தட்டி அவர்களின் 3 வார்த்தை குறியீட்டை உள்ளிடுங்கள்.",
    hi: "आप अभी अपने परिवार से जुड़े नहीं हैं। Connect दबाकर उनका 3 शब्दों का कोड डालें।",
  },
  // Elder app navigation and the About page (UI redesign)
  navHome: { en: "Home", ta: "முகப்பு", hi: "होम" },
  navShowScreen: { en: "Screen", ta: "திரை", hi: "स्क्रीन" },
  navFamily: { en: "Family", ta: "குடும்பம்", hi: "परिवार" },
  navSettings: { en: "Settings", ta: "அமைப்பு", hi: "सेटिंग्स" },
  languageGroupLabel: { en: "Choose language", ta: "மொழியைத் தேர்ந்தெடுங்கள்", hi: "भाषा चुनें" },
  aboutTitle: { en: "About BharatByte", ta: "BharatByte பற்றி", hi: "BharatByte के बारे में" },
  aboutOpenBtn: { en: "About BharatByte", ta: "BharatByte பற்றி", hi: "BharatByte के बारे में" },
  aboutHowTitle: { en: "How it works", ta: "இது எப்படி வேலை செய்கிறது", hi: "यह कैसे काम करता है" },
  aboutStep1: { en: "Say what you need.", ta: "உங்களுக்கு என்ன வேண்டும் என்று சொல்லுங்கள்.", hi: "बताइए आपको क्या चाहिए।" },
  aboutStep2: { en: "Follow one step at a time.", ta: "ஒவ்வொரு படியாகப் பின்பற்றுங்கள்.", hi: "एक-एक कदम करके आगे बढ़िए।" },
  aboutStep3: { en: "Your family can help or teach new tasks.", ta: "உங்கள் குடும்பத்தார் உதவலாம் அல்லது புதிய வேலைகளைக் கற்றுத் தரலாம்.", hi: "आपका परिवार मदद कर सकता है या नए काम सिखा सकता है।" },
  aboutSafetyTitle: { en: "Safety", ta: "பாதுகாப்பு", hi: "सुरक्षा" },
  aboutNoOtp: { en: "BharatByte never asks for your OTP or PIN.", ta: "BharatByte உங்கள் OTP அல்லது PIN ஐ ஒருபோதும் கேட்காது.", hi: "BharatByte कभी आपका OTP या PIN नहीं माँगता।" },
  aboutScreens: { en: "Screenshots are read only on your phone.", ta: "ஸ்கிரீன்ஷாட்கள் உங்கள் போனில் மட்டுமே படிக்கப்படும்.", hi: "स्क्रीनशॉट सिर्फ़ आपके फ़ोन पर पढ़े जाते हैं।" },
  helplineLine: { en: "To report cyber fraud, call", ta: "சைபர் மோசடியைப் புகாரளிக்க அழையுங்கள்", hi: "साइबर धोखाधड़ी की शिकायत के लिए कॉल करें" },
  aboutLanguagesTitle: { en: "Languages", ta: "மொழிகள்", hi: "भाषाएँ" },
  aboutLanguagesBody: { en: "Tamil, Hindi, English and mixed speech.", ta: "தமிழ், இந்தி, ஆங்கிலம் மற்றும் கலந்த பேச்சு.", hi: "तमिल, हिंदी, अंग्रेज़ी और मिली-जुली बोली।" },
  practiceLink: { en: "Try the practice screens", ta: "பயிற்சித் திரைகளை முயற்சிக்கவும்", hi: "अभ्यास स्क्रीन आज़माएँ" },
  forFamiliesLink: { en: "For families", ta: "குடும்பத்தினருக்கு", hi: "परिवार के लिए" },
  moreSectionTitle: { en: "More", ta: "மேலும்", hi: "और" },
  voiceHelperLabel: { en: "Voice helper", ta: "குரல் உதவி", hi: "आवाज़ सहायक" },
  tellFamilyHint: { en: "Stuck or worried? Let your family know.", ta: "சிக்கலா, கவலையா? குடும்பத்தாருக்குத் தெரிவியுங்கள்.", hi: "अटक गए या चिंता है? परिवार को बताइए।" },
  settingsTitle: { en: "Settings", ta: "அமைப்புகள்", hi: "सेटिंग्स" },
  settingsLanguage: { en: "Language", ta: "மொழி", hi: "भाषा" },
  settingsContactTitle: { en: "Family WhatsApp Contact", ta: "குடும்ப WhatsApp தொடர்பு", hi: "परिवार का WhatsApp संपर्क" },
  settingsContactName: { en: "Name", ta: "பெயர்", hi: "नाम" },
  settingsContactPhone: { en: "WhatsApp number", ta: "WhatsApp எண்", hi: "WhatsApp नंबर" },
  settingsContactConsent: { en: "I agree that BharatByte can prepare a message to this person when I ask for help.", ta: "நான் உதவி கேட்கும்போது இவருக்கு BharatByte ஒரு செய்தியைத் தயாரிக்கலாம் என்று ஒப்புக்கொள்கிறேன்.", hi: "मैं सहमत हूँ कि मदद माँगने पर BharatByte इस व्यक्ति के लिए संदेश तैयार कर सकता है।" },
  settingsLargerText: { en: "Larger text (1.25x scale)", ta: "பெரிய எழுத்து (1.25x)", hi: "बड़े अक्षर (1.25x)" },
  settingsPilotMode: { en: "Pilot mode", ta: "Pilot mode", hi: "Pilot mode" },
  settingsPilotResults: { en: "Open pilot results", ta: "Pilot முடிவுகளைத் திற", hi: "Pilot नतीजे खोलें" },
  settingsConnectLink: { en: "Connect to family", ta: "குடும்பத்துடன் இணை", hi: "परिवार से जुड़ें" },
  settingsFamilyMemberLink: { en: "I'm a family member", ta: "நான் குடும்ப உறுப்பினர்", hi: "मैं परिवार का सदस्य हूँ" },
  settingsVoiceSarvam: { en: "Voice: Sarvam", ta: "குரல்: Sarvam", hi: "आवाज़: Sarvam" },
  settingsVoiceBrowser: { en: "Voice: browser", ta: "குரல்: பிரவுசர்", hi: "आवाज़: ब्राउज़र" },
  settingsSave: { en: "Save Settings", ta: "சேமி", hi: "सेव करें" },
  settingsDisplayTitle: { en: "Text size and pilot", ta: "எழுத்து அளவு, பைலட்", hi: "अक्षर का आकार और पायलट" },
  settingsConnectTitle: { en: "Family connection", ta: "குடும்ப இணைப்பு", hi: "परिवार से जुड़ाव" },
  settingsBackBtn: { en: "Back to settings", ta: "அமைப்புகளுக்குத் திரும்பு", hi: "सेटिंग्स पर वापस" },
  tapToSpeakBtn: { en: "Tap to speak", ta: "பேச தட்டுங்கள்", hi: "बोलने के लिए टैप करें" },
  listeningTapToStop: { en: "Listening... Tap to stop", ta: "கேட்கிறேன்... நிறுத்த தொடுங்கள்", hi: "सुन रहा हूँ... रोकने के लिए छुएँ" },
  listeningShort: { en: "Listening...", ta: "கேட்கிறேன்...", hi: "सुन रहा हूँ..." },
  yesBtn: { en: "Yes", ta: "ஆம்", hi: "हाँ" },
  sayAgainBtn: { en: "Say again", ta: "மீண்டும் சொல்", hi: "फिर से बोलें" },
  editBtn: { en: "Edit", ta: "திருத்து", hi: "बदलें" },
  heardPrefix: { en: "Heard:", ta: "கேட்டது:", hi: "सुना:" },
  sendBtn: { en: "Send", ta: "அனுப்பு", hi: "भेजें" },
  repeatBtn: { en: "Repeat", ta: "மீண்டும்", hi: "दोबारा" },
  pauseBtn: { en: "Pause", ta: "நிறுத்து", hi: "रोकें" },
  doneBtn: { en: "Done", ta: "முடிந்தது", hi: "हो गया" },
  simplerBtn: { en: "Say it simpler", ta: "எளிதாகச் சொல்", hi: "आसान भाषा में" },
  backBtn: { en: "Back", ta: "பின்செல்", hi: "पीछे" },
  helpBtn: { en: "Help", ta: "உதவி", hi: "मदद" },
  whatCanYouHelpBtn: { en: "What can you help with?", ta: "நீங்கள் எதில் உதவுவீர்கள்?", hi: "आप किसमें मदद कर सकते हैं?" },
  chromeVoiceNote: { en: "Voice works best in Google Chrome. You can still type above.", ta: "Google Chrome-இல் குரல் நன்றாக வேலை செய்யும். மேலே தட்டச்சும் செய்யலாம்.", hi: "आवाज़ Google Chrome में सबसे अच्छी चलती है। आप ऊपर टाइप भी कर सकते हैं।" },
  micOffNote: { en: "Microphone access is turned off. Allow microphone access in your browser settings or type above.", ta: "மைக்ரோஃபோன் அனுமதி முடக்கப்பட்டுள்ளது. பிரவுசர் அமைப்புகளில் அனுமதியுங்கள் அல்லது மேலே தட்டச்சு செய்யுங்கள்.", hi: "माइक्रोफ़ोन की अनुमति बंद है। ब्राउज़र सेटिंग्स में अनुमति दें या ऊपर टाइप करें।" },
  safetyContinueBtn: { en: "I understand, continue", ta: "புரிந்தது, தொடரலாம்", hi: "समझ गया, आगे बढ़ें" },
  navLandmarkAria: { en: "Main navigation", ta: "முதன்மை வழிசெலுத்தல்", hi: "मुख्य नेविगेशन" },
  homeLinkAria: { en: "BharatByte home", ta: "BharatByte முகப்பு", hi: "BharatByte होम" },
  changeLanguageAria: { en: "Change language", ta: "மொழியை மாற்று", hi: "भाषा बदलें" },
  sendTypedAria: { en: "Send typed message", ta: "தட்டச்சு செய்ததை அனுப்பு", hi: "लिखा संदेश भेजें" },
  sendEditedAria: { en: "Send edited text", ta: "திருத்தியதை அனுப்பு", hi: "बदला हुआ टेक्स्ट भेजें" },
  cancelEditAria: { en: "Cancel edit", ta: "திருத்தத்தை ரத்து செய்", hi: "बदलाव रद्द करें" },
  editHeardAria: { en: "Edit heard text", ta: "கேட்டதைத் திருத்து", hi: "सुना हुआ टेक्स्ट बदलें" },
  micSoundLevelAria: { en: "Microphone sound level", ta: "மைக்ரோஃபோன் ஒலி அளவு", hi: "माइक्रोफ़ोन की आवाज़ का स्तर" },
  openSettingsAria: { en: "Open settings", ta: "அமைப்புகளைத் திற", hi: "सेटिंग्स खोलें" },
  showMyScreenAria: { en: "Show my screen", ta: "என் திரையைக் காட்டு", hi: "मेरी स्क्रीन दिखाएँ" },
  screenPageBackAria: {
    en: "Back to BharatByte home",
    ta: "BharatByte முகப்புக்குத் திரும்பு",
    hi: "BharatByte होम पर वापस जाएँ",
  },
  screenPageBadge: {
    en: "On-device screen help",
    ta: "உங்கள் போனில் திரை உதவி",
    hi: "आपके फ़ोन पर स्क्रीन मदद",
  },
  screenPageTitle: {
    en: "Show me your screen",
    ta: "உங்கள் திரையைக் காட்டுங்கள்",
    hi: "अपनी स्क्रीन दिखाएँ",
  },
  screenPageIntro: {
    en: "Pick a screenshot or share it from another app. Numbers like OTPs and PINs are blacked out on your phone before anything is shown.",
    ta: "மற்றொரு செயலியிலிருந்து பகிருங்கள் அல்லது படத்தைத் தேர்ந்தெடுக்கவும். OTP மற்றும் PIN போன்ற எண்கள் உங்கள் போனிலேயே மறைக்கப்படும்.",
    hi: "कोई स्क्रीनशॉट चुनें या दूसरे ऐप से शेयर करें। कुछ भी दिखने से पहले OTP और PIN जैसे नंबर आपके फ़ोन पर ही छुपा दिए जाते हैं।",
  },
  screenPagePickAria: {
    en: "Choose screenshot image",
    ta: "திரைப்படத்தைத் தேர்ந்தெடுக்கவும்",
    hi: "स्क्रीनशॉट तस्वीर चुनें",
  },
  screenPageLoading: {
    en: "Loading screen reader...",
    ta: "திரை படிப்பான் ஏற்றப்படுகிறது...",
    hi: "स्क्रीन रीडर लोड हो रहा है...",
  },
  screenCacheUnavailable: {
    en: "Cache storage is unavailable in this browser.",
    ta: "இந்த பிரவுசரில் பகிரப்பட்ட பட சேமிப்பு இல்லை.",
    hi: "इस ब्राउज़र में शेयर स्टोरेज उपलब्ध नहीं है।",
  },
  screenNoSharedWaiting: {
    en: "No shared screenshot waiting. Tap Show my screen to pick one.",
    ta: "பகிரப்பட்ட திரைப்படம் இல்லை. ஒன்றைத் தேர்ந்தெடுக்க 'திரையைக் காட்டு' என்பதைத் தட்டுங்கள்.",
    hi: "कोई शेयर किया स्क्रीनशॉट नहीं मिला। चुनने के लिए 'मेरी स्क्रीन दिखाएँ' दबाएँ।",
  },
  screenSharedLoadFailed: {
    en: "Could not load the shared screenshot.",
    ta: "பகிரப்பட்ட திரைப்படத்தை ஏற்ற முடியவில்லை.",
    hi: "शेयर किया गया स्क्रीनशॉट लोड नहीं हो सका।",
  },
  screenHelpTitle: { en: "Screen help", ta: "திரை உதவி", hi: "स्क्रीन मदद" },
  screenStaysOnPhone: { en: "Stays on your phone", ta: "உங்கள் போனிலேயே இருக்கும்", hi: "आपके फ़ोन पर ही रहता है" },
  // --- Proof mode, How BharatByte works, and privacy receipts ---
  settingsProofMode: {
    en: "Proof mode",
    ta: "சரிபார்ப்பு முறை",
    hi: "प्रूफ़ मोड",
  },
  howItWorksBtn: {
    en: "How BharatByte works",
    ta: "BharatByte எப்படி இயங்குகிறது",
    hi: "BharatByte कैसे काम करता है",
  },
  howItWorksTitle: {
    en: "How BharatByte works",
    ta: "BharatByte எப்படி இயங்குகிறது",
    hi: "BharatByte कैसे काम करता है",
  },
  howItWorksSubtitle: {
    en: "Our code decides, optional AI only helps classify, and screenshots never leave your phone.",
    ta: "எங்கள் நிரல் முடிவு செய்கிறது, விருப்ப AI வகைப்படுத்த மட்டுமே உதவுகிறது, ஸ்கிரீன்ஷாட் போனை விட்டுப் போகாது.",
    hi: "हमारा कोड निर्णय लेता है, वैकल्पिक AI सिर्फ़ वर्गीकरण में मदद करता है, और स्क्रीनशॉट कभी फ़ोन से बाहर नहीं जाता।",
  },
  safetyLineTitle: {
    en: "Verified safety architecture",
    ta: "சரிபார்க்கப்பட்ட பாதுகாப்பு அமைப்பு",
    hi: "सत्यापित सुरक्षा व्यवस्था",
  },
  safetyLineStatement: {
    en: "Scam checks run on what you say before routing. Screen-help answers and AI-drafted guides pass deterministic safety validation. The AI interpreter can only return labels from a fixed list.",
    ta: "நீங்கள் சொல்லுவதைப் பிரித்துப் பார்ப்பதற்கு முன் மோசடி சோதனை ஓடுகிறது. திரை உதவி பதில்களும் AI உருவாக்கும் வழிகாட்டிகளும் உறுதியான பாதுகாப்பு சோதனையைத் தாண்டுகின்றன. AI ஒரு நிலையான பட்டியலிலிருந்து மட்டுமே அடையாளம் தர முடியும்.",
    hi: "किसी काम को चुनने से पहले आपके शब्दों पर स्कैम जाँच चलती है। स्क्रीन मदद के जवाब और AI द्वारा बनाए गए गाइड पक्की सुरक्षा जाँच से गुज़रते हैं। AI दुभाषिया केवल तय सूची में से ही लेबल लौटा सकता है।",
  },
  liveStatusTitle: {
    en: "Live status right now",
    ta: "தற்போதைய நேரடி நிலை",
    hi: "अभी की लाइव स्थिति",
  },
  statusVoiceLabel: {
    en: "Voice",
    ta: "குரல்",
    hi: "आवाज़",
  },
  statusVoiceSarvamOk: {
    en: "Sarvam ok",
    ta: "Sarvam சரி",
    hi: "Sarvam ठीक",
  },
  statusVoiceBasic: {
    en: "basic voice",
    ta: "அடிப்படை குரல்",
    hi: "बेसिक आवाज़",
  },
  statusAiLabel: {
    en: "AI",
    ta: "AI",
    hi: "AI",
  },
  statusAiOn: {
    en: "on",
    ta: "இயங்கும்",
    hi: "चालू",
  },
  statusAiOff: {
    en: "off",
    ta: "நிறுத்தம்",
    hi: "बंद",
  },
  statusDbLabel: {
    en: "Database",
    ta: "தரவுத்தளம்",
    hi: "डेटाबेस",
  },
  statusDbNotConfigured: {
    en: "off (no key)",
    ta: "இணைக்கப்படவில்லை",
    hi: "बंद (सेट नहीं)",
  },
  statusDbDown: {
    en: "down",
    ta: "இயங்கவில்லை",
    hi: "बंद है",
  },
  statusOfflineGuidesLabel: {
    en: "Offline guides",
    ta: "ஆஃப்லைன் வழிகாட்டிகள்",
    hi: "ऑफ़लाइन गाइड",
  },
  statusOfflineReady: {
    en: "ready",
    ta: "தயார்",
    hi: "तैयार",
  },
  statusOfflineNotReady: {
    en: "not cached yet — open once online",
    ta: "இன்னும் சேமிக்கப்படவில்லை — இணையத்தில் ஒருமுறை திறக்கவும்",
    hi: "अभी कैश नहीं हुआ — एक बार ऑनलाइन खोलें",
  },
  statusNeedsInternetSummary: {
    en: "Needs internet: voice recognition, spoken replies, AI help and family alerts.",
    ta: "இணையம் தேவை: குரல் அடையாளம், பேசும் பதில்கள், AI உதவி மற்றும் குடும்ப எச்சரிக்கைகள்.",
    hi: "इंटरनेट ज़रूरी है: आवाज़ पहचान, बोलकर जवाब, AI मदद और परिवार अलर्ट।",
  },
  screenOcrEnglishOnlyNotice: {
    en: "Screen reading currently supports English text. Tamil and Hindi app screens may not be recognised reliably.",
    ta: "திரை வாசிப்பு இப்போது ஆங்கில உரைக்கு மட்டுமே வேலை செய்கிறது. தமிழ் மற்றும் இந்தி திரைகளைத் துல்லியமாகப் படிக்க முடியாமல் போகலாம்.",
    hi: "स्क्रीन पढ़ना अभी अंग्रेज़ी टेक्स्ट के लिए काम करता है। तमिल और हिंदी ऐप स्क्रीन शायद ठीक से न पढ़ी जाएँ।",
  },
  pipelineHeading: {
    en: "End-to-end architecture",
    ta: "முழு செயல்முறை அமைப்பு",
    hi: "पूरा पाइपलाइन ढाँचा",
  },
  badgeBuiltByUs: {
    en: "Built by us",
    ta: "நாம் உருவாக்கியது",
    hi: "हमने बनाया",
  },
  badgeExternalApi: {
    en: "External API",
    ta: "வெளிப்புற API",
    hi: "बाहरी API",
  },
  fallbackHeading: {
    en: "If a service fails",
    ta: "ஒரு சேவை நின்றால் என்ன நடக்கும்",
    hi: "अगर कोई सेवा बंद हो जाए",
  },
  privacyTableHeading: {
    en: "What stays on your phone vs what is sent",
    ta: "போனில் இருப்பது vs அனுப்பப்படுவது",
    hi: "फ़ोन पर क्या रहता है और क्या भेजा जाता है",
  },
  qualityHeading: {
    en: "Measured quality numbers",
    ta: "அளவிடப்பட்ட தர எண்கள்",
    hi: "मापे गए गुणवत्ता आँकड़े",
  },
  qualityMissingNote: {
    en: "Run npm run check locally to generate public/build-stats.json.",
    ta: "எண்களை உருவாக்க npm run check இயக்கவும்.",
    hi: "आँकड़े बनाने के लिए npm run check चलाएँ।",
  },
  familyMessageSentReceipt: {
    en: "Your message was sent to your family. No screenshot was sent.",
    ta: "உங்கள் செய்தி உங்கள் குடும்பத்திற்கு அனுப்பப்பட்டது. எந்த ஸ்கிரீன்ஷாட்டும் அனுப்பப்படவில்லை.",
    hi: "आपका संदेश आपके परिवार को भेज दिया गया है। कोई स्क्रीनशॉट नहीं भेजा गया।",
  },
  proofRequestBodyLabel: {
    en: "Raw request body (no image)",
    ta: "அனுப்பப்பட்ட தரவு (படம் இல்லை)",
    hi: "भेजा गया डेटा (कोई तस्वीर नहीं)",
  },
  // --- Voice guidance session (guided 7s listening window + background recovery) ---
  settingsVoiceGuidance: {
    en: "Voice guidance",
    ta: "குரல் வழிகாட்டல்",
    hi: "आवाज़ मार्गदर्शन",
  },
  startVoiceGuidanceBtn: {
    en: "Start voice guidance",
    ta: "குரல் வழிகாட்டலைத் தொடங்கு",
    hi: "आवाज़ मार्गदर्शन शुरू करें",
  },
  stopListeningBtn: {
    en: "Stop",
    ta: "நிறுத்து",
    hi: "रोकें",
  },
  typeInsteadHeading: {
    en: "Type instead",
    ta: "பதிலாக தட்டச்சு செய்",
    hi: "बदले में टाइप करें",
  },
  welcomeBackTapToTalk: {
    en: "Welcome back — tap to talk",
    ta: "மீண்டும் வரவேற்கிறோம் — பேசத் தட்டுங்கள்",
    hi: "वापसी पर स्वागत है — बात करने के लिए दबाएँ",
  },
  voiceWindowHint: {
    en: "Say Done, Repeat, Simpler, Back, Help, or Exit",
    ta: "முடிந்தது, மீண்டும், எளிமை, பின், உதவி, வெளியே என்று சொல்லுங்கள்",
    hi: "हो गया, दोबारा, आसान, पीछे, मदद, या बंद कहें",
  },
  voiceSessionActiveBadge: {
    en: "Voice guidance on",
    ta: "குரல் வழிகாட்டல்",
    hi: "आवाज़ मार्गदर्शन चालू",
  },
  // --- Kolam & marigold UI copy ---
  elderGreeting: {
    en: "Namaste. How can I help today?",
    ta: "வணக்கம். இன்று என்ன உதவி வேண்டும்?",
    hi: "नमस्ते। आज क्या मदद चाहिए?",
  },
  lookForThisLabel: {
    en: "Look for this",
    ta: "இதைத் தேடுங்கள்",
    hi: "यह देखें",
  },
  paymentSlowDownTitle: {
    en: "Slow down · this is a payment",
    ta: "கவனியுங்கள் · இது பணம் செலுத்தும் பகுதி",
    hi: "रुकें और जांचें · यह भुगतान का बटन है",
  },
  scamWhyStoppedTitle: {
    en: "Why I stopped you",
    ta: "நான் ஏன் தடுத்தேன்",
    hi: "मैंने आपको क्यों रोका",
  },
  scamRightThingLine: {
    en: "You did the right thing by asking me.",
    ta: "என்னிடம் கேட்டது மிகவும் சரியான செயல்.",
    hi: "मुझसे पूछकर आपने बिल्कुल सही किया।",
  },
  scamTellFamilyNowBtn: {
    en: "Tell my family now",
    ta: "இப்போதே குடும்பத்திற்குச் சொல்",
    hi: "अभी परिवार को बताएँ",
  },
} satisfies Record<string, LocalText>;

export const GUIDE_CHOICE_LABELS: Record<string, LocalText> = {
  swiggy_change_address: {
    en: "change your Swiggy address",
    ta: "Swiggy முகவரியை மாற்ற",
    hi: "अपना Swiggy पता बदलना",
  },
  whatsapp_video_call: {
    en: "make a WhatsApp video call",
    ta: "WhatsApp வீடியோ கால் செய்ய",
    hi: "WhatsApp वीडियो कॉल करना",
  },
  uber_book_ride: {
    en: "book an Uber",
    ta: "Uber புக் செய்ய",
    hi: "Uber बुक करना",
  },
};

export const APP_DISPLAY_NAMES: Record<string, string> = {
  swiggy: "Swiggy",
  whatsapp: "WhatsApp",
  uber: "Uber",
};

export const SCREEN_NAMES: Record<ScreenName, LocalText> = {
  phone_home: {
    en: "phone home screen",
    ta: "போன் முகப்புத் திரை",
    hi: "फोन होम स्क्रीन",
  },
  swiggy_home: {
    en: "Swiggy home screen",
    ta: "Swiggy முகப்புத் திரை",
    hi: "Swiggy होम स्क्रीन",
  },
  address_list: {
    en: "saved addresses screen",
    ta: "சேமித்த முகவரிகள் திரை",
    hi: "सहेजे गए पते वाली स्क्रीन",
  },
  address_form: {
    en: "address form screen",
    ta: "முகவரி படிவத் திரை",
    hi: "पता भरने वाली स्क्रीन",
  },
  saved: {
    en: "saved confirmation screen",
    ta: "முகவரி சேமித்த திரை",
    hi: "पता सेव होने वाली स्क्रीन",
  },
  wa_chats: {
    en: "WhatsApp chats screen",
    ta: "WhatsApp சேட் பட்டியல்",
    hi: "WhatsApp चैट स्क्रीन",
  },
  wa_chat: {
    en: "WhatsApp chat screen",
    ta: "WhatsApp சேட் திரை",
    hi: "WhatsApp चैट पेज",
  },
  wa_permission: {
    en: "camera and microphone permission screen",
    ta: "கேமரா மற்றும் மைக் அனுமதித் திரை",
    hi: "कैमरा और माइक अनुमति स्क्रीन",
  },
  wa_calling: {
    en: "WhatsApp video calling screen",
    ta: "WhatsApp வீடியோ கால் திரை",
    hi: "WhatsApp वीडियो कॉल स्क्रीन",
  },
  uber_home: {
    en: "Uber home screen",
    ta: "Uber முகப்புத் திரை",
    hi: "Uber होम स्क्रीन",
  },
  uber_search: {
    en: "Uber destination search screen",
    ta: "Uber இடத் தேடல் திரை",
    hi: "Uber जगह खोजने वाली स्क्रीन",
  },
  uber_rides: {
    en: "Uber ride selection screen",
    ta: "Uber வண்டி தேர்வுத் திரை",
    hi: "Uber राइड चुनने वाली स्क्रीन",
  },
  uber_booked: {
    en: "Uber booking confirmed screen",
    ta: "Uber புக்கிங் உறுதித் திரை",
    hi: "Uber बुकिंग पक्की होने वाली स्क्रीन",
  },
  real_app: {
    en: "your app",
    ta: "உங்கள் ஆப்",
    hi: "आपका ऐप",
  },
};

/**
 * Formats the full safety warning message for a given language and scam reason.
 */
export function formatSafetyReply(lang: Lang, reason: SafetyReason | null): string {
  const base = MESSAGES.safetyBase[lang];
  if (reason === "remote_app") {
    return `${base} ${MESSAGES.safetyExtraRemoteApp[lang]}`;
  }
  if (reason === "money_pressure") {
    return `${base} ${MESSAGES.safetyExtraMoneyPressure[lang]}`;
  }
  return base;
}

/**
 * Formats the generic completion message for family-taught guides and any guide
 * without a dedicated simulated final screen.
 */
export function formatGenericCompletion(
  lang: Lang,
  taskTitle: string,
  appName: string
): string {
  if (lang === "ta") {
    return `முடிந்தது. ${appName}-இல் '${taskTitle}' செய்து முடித்தீர்கள்.`;
  }
  if (lang === "hi") {
    return `हो गया। आपने ${appName} पर '${taskTitle}' पूरा किया।`;
  }
  return `Done. You finished '${taskTitle}' on ${appName}.`;
}

/**
 * Formats an either-or clarification prompt when two guides match closely.
 */
export function formatEitherOrClarify(
  lang: Lang,
  firstGuideId: string,
  secondGuideId: string
): string {
  const first = GUIDE_CHOICE_LABELS[firstGuideId]?.[lang] ?? firstGuideId;
  const second = GUIDE_CHOICE_LABELS[secondGuideId]?.[lang] ?? secondGuideId;

  if (lang === "ta") {
    return `நீங்கள் ${first} விரும்புகிறீர்களா அல்லது ${second} விரும்புகிறீர்களா?`;
  }
  if (lang === "hi") {
    return `क्या आप ${first} चाहते हैं या ${second}?`;
  }
  return `Do you want to ${first} or ${second}?`;
}

/**
 * Formats the screen-recovery confirmation line followed by the step's instruction.
 */
export function formatScreenConfirmReply(
  lang: Lang,
  screen: ScreenName,
  stepInstruction: string
): string {
  const screenName = SCREEN_NAMES[screen][lang];
  if (lang === "ta") {
    return `புரிந்தது, நீங்கள் இப்போது ${screenName}யில் இருக்கிறீர்கள். ${stepInstruction}`;
  }
  if (lang === "hi") {
    return `समझ गया, आप अभी ${screenName} पर हैं। ${stepInstruction}`;
  }
  return `Got it, you are on the ${screenName}. ${stepInstruction}`;
}

/**
 * Formats the step-aware screen suggestion shown on /screen when OCR matches a
 * guide step screen + target button before any question is asked.
 */
export function formatScreenStepSuggestion(
  lang: Lang,
  screen: ScreenName,
  appName: string,
  taskTitle: string
): string {
  const stepScreenName = SCREEN_NAMES[screen]?.[lang] ?? SCREEN_NAMES.real_app[lang];
  if (lang === "ta") {
    return `இது ${appName}-இன் ${stepScreenName} போலத் தெரிகிறது. இங்கிருந்து '${taskTitle}' தொடரவா?`;
  }
  if (lang === "hi") {
    return `यह ${appName} की ${stepScreenName} जैसी लग रही है। यहीं से '${taskTitle}' आगे बढ़ाएँ?`;
  }
  return `This looks like the ${stepScreenName} in ${appName}. Continue '${taskTitle}' from here?`;
}

/**
 * Formats the card shown when a family-taught guide matches the elder's question.
 */
export function formatFamilyTaughtGuide(lang: Lang, cleanTitle: string): string {
  if (lang === "ta") {
    return `உங்கள் குடும்பம் இதைச் சொல்லிக் கொடுத்தது: ${cleanTitle}`;
  }
  if (lang === "hi") {
    return `आपके परिवार ने यह सिखाया है: ${cleanTitle}`;
  }
  return `Your family taught you this: ${cleanTitle}`;
}

/**
 * Formats the card shown when an official guide matches the elder's question.
 */
export function formatOfficialMatchGuide(lang: Lang, cleanTitle: string): string {
  if (lang === "ta") {
    return `இதற்கு என்னிடம் வழிகாட்டி உள்ளது: ${cleanTitle}`;
  }
  if (lang === "hi") {
    return `मेरे पास इसके लिए एक गाइड है: ${cleanTitle}`;
  }
  return `I have a guide for this: ${cleanTitle}`;
}

/**
 * Formats the collapsed toggle label listing all available guides at the bottom.
 */
export function formatSeeAllGuides(lang: Lang, count: number): string {
  if (lang === "ta") {
    return `அனைத்து வழிகாட்டிகளும் (${count})`;
  }
  if (lang === "hi") {
    return `सभी गाइड देखें (${count})`;
  }
  return `See all guides (${count})`;
}

/**
 * Formats the voice-call confirmation question, never auto-dialing.
 */
export function formatCallConfirmTitle(
  lang: Lang,
  name: string,
  relation: string | null
): string {
  const label = relation ? `${name} (${relation})` : name;
  if (lang === "ta") {
    return `${label}-ஐ அழைக்கவா?`;
  }
  if (lang === "hi") {
    return `क्या ${label} को कॉल करें?`;
  }
  return `Call ${label}?`;
}

/**
 * Formats a localized "Call <name>" button label.
 */
export function formatCallPersonBtn(lang: Lang, name: string): string {
  if (lang === "ta") {
    return `${name}-ஐ அழை`;
  }
  if (lang === "hi") {
    return `${name} को कॉल करें`;
  }
  return `Call ${name}`;
}

/**
 * Formats the spoken capability list for "What can you do?".
 */
export function formatCapabilitiesReply(
  lang: Lang,
  guideTitles: readonly string[]
): string {
  const listText = guideTitles.slice(0, 6).join(", ");
  if (lang === "ta") {
    return listText
      ? `நான் ${listText} ஆகியவற்றில் உதவ முடியும். மேலும் 'Show my screen' அல்லது குடும்ப அழைப்பிலும் உதவுவேன்.`
      : "நான் உங்கள் போனைப் பாதுகாப்பாகப் பயன்படுத்தவும், திரையைப் படிக்கவும், குடும்பத்தை அழைக்கவும் உதவ முடியும்.";
  }
  if (lang === "hi") {
    return listText
      ? `मैं ${listText} में मदद कर सकता हूँ, और आपकी स्क्रीन पढ़कर या परिवार को कॉल करने में भी मदद कर सकता हूँ।`
      : "मैं आपको फोन सुरक्षित तरीके से चलाने, स्क्रीन पढ़ने और परिवार को कॉल करने में मदद कर सकता हूँ।";
  }
  return listText
    ? `I can help with ${listText}. You can also tap Show my screen or Tell my family.`
    : "I can help you use apps step by step, read your screen, or call your family.";
}

/**
 * Formats the connected family heading after pairing succeeds.
 */
export function formatConnectedToFamily(lang: Lang, familyName: string): string {
  if (lang === "ta") {
    return `${familyName} உடன் இணைக்கப்பட்டது`;
  }
  if (lang === "hi") {
    return `${familyName} से जुड़ गए`;
  }
  return `Connected to ${familyName}`;
}

/** "Step 2 of 4" progress label for the current guide step. */
export function formatStepOf(lang: Lang, step: number, total: number): string {
  if (lang === "ta") return `படி ${step} / ${total}`;
  if (lang === "hi") return `चरण ${step} / ${total}`;
  return `Step ${step} of ${total}`;
}

/** "Did you say: '…'?" confirmation for a low-confidence hearing. */
export function formatDidYouSay(lang: Lang, text: string): string {
  if (lang === "ta") return `நீங்கள் சொன்னது: '${text}'?`;
  if (lang === "hi") return `क्या आपने कहा: '${text}'?`;
  return `Did you say: '${text}'?`;
}

/** One-line receipt shown to everyone right after POST /api/screen/ask completes. */
export function formatScreenAskPrivacyReceipt(
  lang: Lang,
  lineCount: number
): string {
  if (lang === "ta") {
    return `திரைப்படம் இந்த போனிலேயே படிக்கப்பட்டது. படம் எதுவும் பதிவேற்றப்படவில்லை. BharatByte AI-யிடம் கேளுங்கள் என்பதைத் தட்டிய பிறகு ${lineCount} வரிகள் திரை உரை அனுப்பப்பட்டன.`;
  }
  if (lang === "hi") {
    return `स्क्रीनशॉट इसी फ़ोन पर पढ़ा गया। कोई तस्वीर अपलोड नहीं की गई। BharatByte AI से पूछें दबाने के बाद स्क्रीन टेक्स्ट की ${lineCount} पंक्तियाँ भेजी गईं।`;
  }
  return `Screenshot read on this phone. No image uploaded. ${lineCount} lines of screen text were sent after you tapped Ask BharatByte AI.`;
}

/** Label showing the check run date from public/build-stats.json. */
export function formatFromCheckRunDate(lang: Lang, dateStr: string): string {
  if (lang === "ta") return `${dateStr} அன்று இயக்கிய சோதனையிலிருந்து`;
  if (lang === "hi") return `${dateStr} को चली जाँच से`;
  return `from the check run on ${dateStr}`;
}

/** "You did all {n} steps. I showed the way." completion title. */
export function formatCompletionTitle(lang: Lang, stepCount: number): string {
  if (lang === "ta") {
    return `நீங்கள் ${stepCount} படிகளையும் முடித்துவிட்டீர்கள். நான் வழி காட்டினேன்.`;
  }
  if (lang === "hi") {
    return `आपने सभी ${stepCount} चरण पूरे किए। मैंने रास्ता दिखाया।`;
  }
  return `You did all ${stepCount} steps. I showed the way.`;
}

/** "Next time, say “{phrase}” and I’ll guide you again." completion hint. */
export function formatNextTimeHint(lang: Lang, phrase: string): string {
  if (lang === "ta") {
    return `அடுத்த முறை “${phrase}” என்று சொல்லுங்கள், மீண்டும் வழிகாட்டுவேன்.`;
  }
  if (lang === "hi") {
    return `अगली बार “${phrase}” कहिए, मैं फिर से मार्गदर्शन करूँगा।`;
  }
  return `Next time, say “${phrase}” and I’ll guide you again.`;
}

/** Proof mode chip text inside ScreenHelp showing sent line count and zero images. */
export function formatProofSentLines(lang: Lang, lineCount: number): string {
  if (lang === "ta") return `sent: ${lineCount} text lines, 0 images`;
  if (lang === "hi") return `sent: ${lineCount} text lines, 0 images`;
  return `sent: ${lineCount} text lines, 0 images`;
}

/**
 * Picks a full multi-word start phrase (>= 2 words) in the requested reply language
 * for the completion card's "Next time, say …" hint, or null if none exists.
 */
export function pickStartPhraseForLang(
  phrases: readonly string[] | undefined,
  lang: Lang
): string | null {
  if (!phrases || phrases.length === 0) return null;

  for (const raw of phrases) {
    const phrase = raw.trim();
    const words = phrase.split(/\s+/).filter(Boolean);
    if (words.length < 2) continue;

    if (lang === "ta" && /[\u0B80-\u0BFF]/.test(phrase)) {
      return phrase;
    }
    if (lang === "hi" && /[\u0900-\u097F]/.test(phrase)) {
      return phrase;
    }
    if (
      lang === "en" &&
      !/[\u0B80-\u0BFF\u0900-\u097F]/.test(phrase) &&
      !/\b(?:pannanum|maathanum|mathanum|venum|mugavari|badalna|karna)\b/i.test(phrase)
    ) {
      return phrase;
    }
  }

  return null;
}
