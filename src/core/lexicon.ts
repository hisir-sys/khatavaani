/**
 * Vocabulary for the rules-first intent parser. Every list is folded with the same
 * function used on the input, so Latin spellings ("udhaar", "udhar") and Devanagari
 * ("उधार") land on the same keys.
 */
import { foldSet } from './text';

// ---- grammar -----------------------------------------------------------------------
/** Postpositions that follow a customer name. "ko/ne/se" are strong, "ka/ki/ke" can also follow an item. */
export const POST_STRONG = foldSet('ko ne se को ने से');
export const POST_MEDIUM = foldSet('ka ki ke का की के');
export const POST_PAR = foldSet('par पर');
/** English prepositions that introduce a customer name: "for Ramesh", "from Ramesh". */
export const PREP_EN = foldSet('for to from of by');

export const CURRENCY = foldSet(
  'rupaye rupaiye rupaya rupya rupiya rupiye rupees rupee rupe rs rupai रुपये रुपए रूपये रुपया रूपया रुपयों रु रू paise paisa पैसे',
);

export const UNITS = foldSet(
  'kilo kg kgs gram gm gms litre liter ltr packet pkt pcs piece pieces dozen darjan dozan bag bori boriya bottle botal peti ' +
    'किलो ग्राम लीटर पैकेट दर्जन बोतल पीस बोरी बोरे',
);

export const HONORIFICS = foldSet(
  'ji jee bhai bhaiya bhaisahab sahab saab sahib sir madam maam didi chacha chachi bua mama mami uncle aunty aunt bhabhi dada dadi nana nani mr mrs ms shri shree smt ' +
    'जी भाई भैया साहब साहिब सर मैडम दीदी चाचा चाची बुआ मामा मामी अंकल आंटी भाभी दादा दादी नाना नानी श्री',
);

// ---- intents -----------------------------------------------------------------------
export const UNDO_STRONG = foldSet('undo galat ghalat hatao hatado hataiye mitao mitado mitaiye ulta radd rad गलत हटाओ हटादो हटाइए मिटाओ मिटादो उलटा रद्द रद');
export const UNDO_WEAK = foldSet('hata mita हटा मिटा');
export const UNDO_VERB = foldSet('delete remove cancel');
export const UNDO_TARGET = foldSet('last entry pichli pichla aakhri akhri latest previous आख़िरी आखिरी पिछली पिछला एंट्री');
export const GIVE_WORDS = foldSet('do de dijiye diji दो दे दीजिए दीजिये');

export const REMIND = foldSet('yaad remind reminder reminders tagada tagaada याद रिमाइंड रिमाइंडर तगादा');
export const MESSAGE = foldSet('whatsapp message msg sandesh मैसेज संदेश');
export const SEND = foldSet('bhejo bhej send भेजो भेज');

export const DUES_STRONG = foldSet(
  'kiska kisko kiski kiske sabka sabki sabke sabhi dues pending outstanding saare किसका किसको किसकी किसके सबका सबकी सबके सभी सारे',
);
export const DUES_PEOPLE = foldSet('kaun kaunkaun logon logo log lok कौन लोगों लोग');
export const DUES_ALL = foldSet('total poora puri sab कुल पूरा पूरी सब');

export const BALANCE = foldSet('hisaab hisab balance baaki baki dena dene owe owes owed khata khaata हिसाब बैलेंस बाकी खाता');
export const QUERY = foldSet(
  'kitna kitne kitni kya batao bataiye batana bata btao btaiye dikhao dikhaiye dikha how what show tell check much puchho pucho कितना कितने कितनी क्या बताओ बताइए बताना बता दिखाओ दिखाइए दिखा',
);

/** Words that clearly mean "he owes more now". */
export const CREDIT_STRONG = foldSet(
  'udhar udhaar udhari credit credited borrowed borrow liya lia kharida kharide kharidi bought buy lekar owes उधार उधारी लिया क्रेडिट खरीदा खरीदे खरीदी',
);
/** Words that mean "write it down" and say nothing about direction on their own. */
export const CREDIT_WEAK = foldSet('likh likho likhna likhdo likhdena likhiye add jod jodo jodna jodiye note entry record लिख लिखो लिखना लिखिए जोड जोडो जोडना जोडिए');
/** Words that clearly mean "he paid". */
export const PAY_STRONG = foldSet(
  'jama jamaa mile mila mili mil chuka chuke chukaya chukaye chukai wapas waapas paid pay pays payment received receive deposit deposited nakad cash aaye aaya aayi ' +
    'जमा मिले मिला मिली चुका चुके चुकाया चुकाए चुकाये वापस पेमेंट रिसीव कैश नकद आए आया आई',
);
/** "diya/diye/de": gave. Direction comes from the postposition (ne = he paid, ko = we gave). */
export const GAVE = foldSet('diya diye diyaa dediya dediye dedi gave give dena दिया दिए दिये दी दे देना');
export const TOOK_VERB = foldSet('le lekar liye li ले');
export const WENT = foldSet('gaya gayi gaye गया गयी गई गए');

// ---- confirmations -----------------------------------------------------------------
export const YES = foldSet('haan han haa ha yes yeah yep ok okay theek thik sahi bilkul हाँ हां हा ठीक सही बिलकुल');
export const NO = foldSet('nahi nahin nahee no nope cancel radd naa नहीं नही ना रद्द');
export const NEW_WORDS = foldSet('naya nayi nayaa new नया नई नयी');
export const ORD_FIRST = foldSet('pehla pahla pehle first पहला पहले');
export const ORD_SECOND = foldSet('doosra dusra dusre second दूसरा दूसरे');
export const ORD_THIRD = foldSet('teesra tisra third तीसरा');

// ---- filler: never part of a name or an item ---------------------------------------
export const FILLER = foldSet(
  'aaj kal abhi subah shaam raat pehle phir fir aur and ya or please plz pls zara thoda thodi bhi hi to kar karo karna kiya kiye ' +
    'hai hain hu hoon tha thi the ho hona mera meri mere hamara hamare apna apne yeh ye woh wo is us isko usko isme usme mein me main mai ' +
    'maine humne mujhe mujhko hum hame tum aap naya nayi new customer grahak ka ki ke ko ne se par ' +
    'आज कल अभी सुबह शाम रात फिर और या कृपया ज़रा थोड़ा भी ही तो कर करो करना किया किये है हैं हूं हूँ था थी थे हो मेरा मेरी मेरे हमारा हमारे ' +
    'यह ये वह वो इस उस को में मैं मैंने हमने मुझे हम तुम आप ग्राहक the a an please also',
);

export const ALL_VOCAB: Set<string> = new Set<string>();
for (const s of [
  POST_STRONG, POST_MEDIUM, POST_PAR, PREP_EN, CURRENCY, UNITS, HONORIFICS, UNDO_STRONG, UNDO_WEAK, UNDO_VERB, UNDO_TARGET,
  GIVE_WORDS, REMIND, MESSAGE, SEND, DUES_STRONG, DUES_PEOPLE, DUES_ALL, BALANCE, QUERY, CREDIT_STRONG, CREDIT_WEAK, PAY_STRONG,
  GAVE, TOOK_VERB, WENT, YES, NO, NEW_WORDS, ORD_FIRST, ORD_SECOND, ORD_THIRD, FILLER,
]) {
  for (const k of s) ALL_VOCAB.add(k);
}
