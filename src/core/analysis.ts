import {
  CaseRecord,
  CompletenessSummary,
  CopilotStatusMessage,
  FieldCompletenessStatus,
  FieldKey,
  FollowupQuestion,
} from "./types";
import { FIELD_SPEC_MAP, FIELD_SPECS } from "./fields";

/**
 * Deterministic completeness calculation per Blueprint Section 6.
 * Required = weight 3, Important = weight 2, Optional = weight 1.
 * Displays tier counts alongside weighted percentage so the score never hides missing critical fields.
 */
export function computeCompleteness(caseRecord: CaseRecord): CompletenessSummary {
  const fieldStatuses = {} as Record<FieldKey, FieldCompletenessStatus>;
  const missingChips: CompletenessSummary["missingChips"] = [];
  const blockerReasons: string[] = [];

  let earnedWeight = 0;
  let totalWeight = 0;

  let requiredComplete = 0;
  let requiredTotal = 0;
  let importantComplete = 0;
  let importantTotal = 0;
  let optionalComplete = 0;
  let optionalTotal = 0;

  for (const spec of FIELD_SPECS) {
    totalWeight += spec.weight;
    if (spec.tier === "required") requiredTotal++;
    if (spec.tier === "important") importantTotal++;
    if (spec.tier === "optional") optionalTotal++;

    const activeFacts = caseRecord.facts.filter(
      (f) => f.active && f.fieldKey === spec.key
    );
    const openConflict = caseRecord.conflicts.find(
      (c) => c.fieldKey === spec.key && !c.resolved
    );

    let status: FieldCompletenessStatus = "Missing";

    if (openConflict) {
      status = "Conflicting";
      if (spec.tier === "required") {
        blockerReasons.push(`Unresolved conflict on required field: ${spec.label}`);
      }
    } else if (activeFacts.length === 0) {
      status = "Missing";
      if (spec.tier === "required" || spec.tier === "important") {
        missingChips.push({
          fieldKey: spec.key,
          label: spec.missingChipLabel,
          tier: spec.tier,
        });
      }
      if (spec.tier === "required") {
        blockerReasons.push(`Required field missing: ${spec.label}`);
      }
    } else {
      const hasUnclear = activeFacts.some(
        (f) => f.evidenceStatus === "Unclear" || f.confidence < 0.6
      );
      const hasUngrounded = activeFacts.some(
        (f) => f.origin !== "caseworker" && !f.sourceQuote
      );

      if (hasUnclear) {
        status = "Unclear";
        if (spec.tier === "required" || spec.tier === "important") {
          missingChips.push({
            fieldKey: spec.key,
            label: `${spec.label} unclear`,
            tier: spec.tier,
          });
        }
        if (spec.tier === "required") {
          blockerReasons.push(`Required field is unclear: ${spec.label}`);
        }
      } else if (hasUngrounded) {
        status = "Needs confirmation";
        earnedWeight += spec.weight * 0.5;
      } else {
        status = "Complete";
        earnedWeight += spec.weight;
        if (spec.tier === "required") requiredComplete++;
        if (spec.tier === "important") importantComplete++;
        if (spec.tier === "optional") optionalComplete++;
      }
    }

    fieldStatuses[spec.key] = status;
  }

  if (!caseRecord.consent.consented) {
    blockerReasons.unshift("Caller recording consent must be recorded before approval");
  }

  const weightedScore = Math.round((earnedWeight / totalWeight) * 100);

  return {
    weightedScore,
    requiredComplete,
    requiredTotal,
    importantComplete,
    importantTotal,
    optionalComplete,
    optionalTotal,
    fieldStatuses,
    missingChips,
    blockerReasons,
  };
}

interface QuestionTemplate {
  english: string;
  hindi: string;
  telugu: string;
  tamil: string;
  templateLabel: FollowupQuestion["templateLabel"];
}

const QUESTION_TEMPLATES: Partial<Record<FieldKey, QuestionTemplate>> = {
  promised_wage: {
    english: "Can you confirm the exact monthly or daily wage promised when you started?",
    hindi: "काम शुरू करते समय हर महीने या रोज़ की तय मज़दूरी कितनी बताई गई थी?",
    telugu: "పని మొదలుపెట్టినప్పుడు నెలకి లేదా రోజుకి ఎంత జీతం ఇస్తామని చెప్పారు?",
    tamil: "வேலை தொடங்கியபோது மாதம் அல்லது நாளுக்கு எவ்வளவு சம்பளம் பேசியிருந்தார்கள்?",
    templateLabel: "Prepared template (reviewed)",
  },
  work_start_date: {
    english: "Which date or week did you begin working on this site?",
    hindi: "आपने इस काम की शुरुआत किस तारीख या हफ्ते में की थी?",
    telugu: "మీరు ఈ పని ఏ తేదీన లేదా ఏ వారంలో మొదలుపెట్టారు?",
    tamil: "இந்த வேலையை எந்த தேதி அல்லது வாரத்தில் தொடங்கினீர்கள்?",
    templateLabel: "Prepared template (reviewed)",
  },
  contractor_contact: {
    english: "Do you have the contractor's phone number or a contact who knows it?",
    hindi: "क्या आपके पास ठेकेदार का मोबाइल नंबर है, या किसी साथी के पास है?",
    telugu: "మీ దగ్గర మేస్త్రి ఫోన్ నంబర్ ఉందా, లేదా వేరే ఎవరి దగ్గరైనా ఉందా?",
    tamil: "உங்களிடம் ஒப்பந்ததாரரின் போன் எண் உள்ளதா, அல்லது வேறு யாரிடமாவது உள்ளதா?",
    templateLabel: "Prepared template (reviewed)",
  },
  last_payment_date: {
    english: "When was the last payment received, and how was it paid (cash or UPI)?",
    hindi: "आख़िरी बार पैसे कब मिले थे, और नक़द मिले थे या UPI से?",
    telugu: "చివరిసారి డబ్బు ఎప్పుడు ఇచ్చారు, నగదుగానా లేక UPI లోనా?",
    tamil: "கடைசியாக பணம் எப்போது கிடைத்தது, ரொக்கமாகவா அல்லது UPI மூலமா?",
    templateLabel: "Prepared template (reviewed)",
  },
  amount_received: {
    english: "How much total money have you received so far from the contractor?",
    hindi: "अब तक ठेकेदार से कुल कितने रुपये मिल चुके हैं?",
    telugu: "ఇప్పటివరకు మేస్త్రి దగ్గర నుంచి మొత్తం ఎంత డబ్బు అందింది?",
    tamil: "இதுவரை ஒப்பந்ததாரரிடமிருந்து மொத்தம் எவ்வளவு பணம் பெற்றுள்ளீர்கள்?",
    templateLabel: "Prepared template (reviewed)",
  },
  amount_owed: {
    english: "How much total wage balance do you estimate is still unpaid?",
    hindi: "आपके हिसाब से कुल कितने रुपये अभी बकाया हैं?",
    telugu: "మీ లెక్క ప్రకారం ఇంకా మొత్తం ఎంత డబ్బు రావాలి?",
    tamil: "உங்கள் கணக்குப்படி இன்னும் எவ்வளவு சம்பள பாக்கி உள்ளது?",
    templateLabel: "Prepared template (reviewed)",
  },
  evidence_available: {
    english: "Do you have any WhatsApp messages, UPI screenshots, or attendance cards?",
    hindi: "क्या आपके पास WhatsApp मैसेज, UPI स्क्रीनशॉट या हाज़िरी कार्ड है?",
    telugu: "మీ దగ్గర WhatsApp మెసేజ్‌లు, UPI రసీదులు లేదా హాజరు కార్డు ఉందా?",
    tamil: "உங்களிடம் WhatsApp செய்திகள், UPI ரசீதுகள் அல்லது வருகை அட்டை உள்ளதா?",
    templateLabel: "Prepared template (reviewed)",
  },
  work_end_date: {
    english: "Are you still working there, or what was your last day at work?",
    hindi: "क्या आप अभी भी वहाँ काम कर रहे हैं, या काम छोड़ने की आख़िरी तारीख क्या थी?",
    telugu: "మీరు ఇంకా అక్కడే పని చేస్తున్నారా, లేక చివరి రోజు ఎప్పుడు?",
    tamil: "நீங்கள் இன்னும் அங்கே வேலை செய்கிறீர்களா, அல்லது கடைசி வேலை நாள் எது?",
    templateLabel: "Prepared template (reviewed)",
  },
  worker_contact: {
    english: "What is the best phone number to reach you for follow-up updates?",
    hindi: "आगे की जानकारी के लिए आपसे किस मोबाइल नंबर पर संपर्क किया जा सकता है?",
    telugu: "తదుపరి సమాచారం కోసం మిమ్మల్ని ఏ ఫోన్ నంబర్‌లో సంప్రదించాలి?",
    tamil: "தொடர் தகவல்களுக்கு உங்களை எந்த போன் எண்ணில் தொடர்பு கொள்ளலாம்?",
    templateLabel: "Prepared template (reviewed)",
  },
  employer_contractor: {
    english: "What is the full name of the contractor or company supervising your work?",
    hindi: "काम करवाने वाले ठेकेदार या कंपनी का पूरा नाम क्या है?",
    telugu: "మీతో పని చేయించిన మేస్త్రి లేదా కంపెనీ పూర్తి పేరు ఏమిటి?",
    tamil: "உங்களுக்கு வேலை கொடுத்த ஒப்பந்ததாரர் அல்லது நிறுவனத்தின் முழு பெயர் என்ன?",
    templateLabel: "Prepared template (reviewed)",
  },
  workplace: {
    english: "Where is the exact site, factory, or household located?",
    hindi: "जहाँ आप काम करते थे, उस साइट, फ़ैक्टरी या घर का पूरा पता क्या है?",
    telugu: "మీరు పని చేసిన సైట్, ఫ్యాక్టరీ లేదా ఇల్లు ఖచ్చితంగా ఎక్కడ ఉంది?",
    tamil: "நீங்கள் வேலை செய்த இடம், தொழிற்சாலை அல்லது வீடு எங்கே உள்ளது?",
    templateLabel: "Prepared template (reviewed)",
  },
  requested_assistance: {
    english: "What support are you hoping for—helpline mediation, notice, or wage recovery?",
    hindi: "आप किस तरह की मदद चाहते हैं—समझौता, नोटिस या बकाया मज़दूरी दिलाना?",
    telugu: "మీకు ఎలాంటి సహాయం కావాలి—మధ్యవర్తిత్వం, నోటీసు లేదా బకాయి వేతనం ఇప్పించడమా?",
    tamil: "உங்களுக்கு என்ன உதவி தேவை—சமரச பேச்சுவார்த்தையா, நோட்டீஸா அல்லது சம்பள மீட்பா?",
    templateLabel: "Prepared template (unverified)",
  },
  witnesses: {
    english: "Did any co-workers work alongside you who can confirm your work days?",
    hindi: "क्या कोई अन्य साथी आपके साथ काम कर रहा था जो इसकी पुष्टि कर सके?",
    telugu: "మీతో పాటు పనిచేసిన తోటి కార్మికులు ఎవరైనా ఉన్నారా?",
    tamil: "உங்களுடன் வேலை செய்த சக தொழிலாளர்கள் யாராவது சாட்சி சொல்ல முடியுமா?",
    templateLabel: "Prepared template (reviewed)",
  },
};

/**
 * Ranks up to 3 follow-up questions deterministically per Blueprint Section 8:
 * (1) conflicts on required fields
 * (2) missing/unclear required fields
 * (3) conflicts on important fields
 * (4) missing/unclear important fields
 * (5) confirmation-needed fields
 */
export function generatePrioritizedFollowups(
  caseRecord: CaseRecord,
  completeness: CompletenessSummary
): FollowupQuestion[] {
  const candidates: FollowupQuestion[] = [];

  for (const spec of FIELD_SPECS) {
    const status = completeness.fieldStatuses[spec.key];
    if (status === "Complete") continue;

    let priorityRank = 99;
    let reasonLabel = "";

    if (status === "Conflicting" && spec.tier === "required") {
      priorityRank = 1;
      reasonLabel = "Conflicting required detail";
    } else if (
      (status === "Missing" || status === "Unclear") &&
      spec.tier === "required"
    ) {
      priorityRank = 2;
      reasonLabel = status === "Unclear" ? "Unclear required detail" : "Missing required detail";
    } else if (status === "Conflicting" && spec.tier === "important") {
      priorityRank = 3;
      reasonLabel = "Conflicting payment/work detail";
    } else if (
      (status === "Missing" || status === "Unclear") &&
      spec.tier === "important"
    ) {
      priorityRank = 4;
      reasonLabel = status === "Unclear" ? "Unclear important detail" : "Missing important detail";
    } else if (status === "Needs confirmation") {
      priorityRank = 5;
      reasonLabel = "Needs confirmation";
    }

    if (priorityRank === 99) continue;

    const tmpl = QUESTION_TEMPLATES[spec.key] || {
      english: `Could you clarify ${spec.label.toLowerCase()}?`,
      hindi: `कृपया "${spec.label}" के बारे में और जानकारी दें।`,
      telugu: `దయచేసి "${spec.label}" గురించి స్పష్టంగా చెప్పగలరా?`,
      tamil: `தயவுசெய்து "${spec.label}" குறித்து தெளிவுபடுத்த முடியுமா?`,
      templateLabel: "Prepared template (unverified)" as const,
    };

    const qId = `q-${spec.key}`;
    const asked = caseRecord.askedFollowupIds.includes(qId);

    candidates.push({
      id: qId,
      fieldKey: spec.key,
      priorityRank,
      reasonLabel,
      english: tmpl.english,
      hindi: tmpl.hindi,
      telugu: tmpl.telugu,
      tamil: tmpl.tamil,
      templateLabel: tmpl.templateLabel,
      asked,
    });
  }

  candidates.sort((a, b) => {
    if (a.asked !== b.asked) return a.asked ? 1 : -1;
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return FIELD_SPEC_MAP[b.fieldKey].weight - FIELD_SPEC_MAP[a.fieldKey].weight;
  });

  // Show at most 3 unasked prioritized questions (or top 3 if all asked)
  const unasked = candidates.filter((c) => !c.asked);
  return (unasked.length > 0 ? unasked : candidates).slice(0, 3);
}

/**
 * Generates calm, non-judgmental status feedback per prompt.md §5.
 */
export function buildCalmCopilotStatus(
  caseRecord: CaseRecord,
  completeness: CompletenessSummary,
  isListening: boolean,
  noiseAlert: boolean
): CopilotStatusMessage {
  if (caseRecord.status === "approved") {
    return {
      tone: "success",
      text: `Approved by ${caseRecord.approvedBy || caseRecord.caseworkerName}. Record is locked and ready to export.`,
    };
  }

  if (noiseAlert) {
    return {
      tone: "warning",
      text: "Hard to hear: ask the caller to repeat. Low-confidence words are marked with a dotted underline.",
    };
  }

  if (isListening) {
    const langName =
      caseRecord.language === "te-en"
        ? "Telugu-English"
        : caseRecord.language === "hi-en"
        ? "Hindi-English"
        : caseRecord.language === "ta-en"
        ? "Tamil-English"
        : caseRecord.language === "en"
        ? "English"
        : "mixed Indic";
    return {
      tone: "listening",
      text: `Heard ${langName}, transcribing live. Hold Space or tap mic to pause.`,
    };
  }

  const openConflict = caseRecord.conflicts.find((c) => !c.resolved);
  if (openConflict && openConflict.assertions.length >= 2) {
    const vals = openConflict.assertions.map((a) => a.displayValue).slice(0, 2);
    return {
      tone: "conflict",
      text: `${openConflict.fieldLabel} differs: ${vals[0]} vs ${vals[1]}. Confirm?`,
    };
  }

  const missingReq = completeness.requiredTotal - completeness.requiredComplete;
  if (missingReq > 0) {
    return {
      tone: "warning",
      text: `${missingReq} required ${missingReq === 1 ? "detail" : "details"} still missing or unclear before approval.`,
    };
  }

  return {
    tone: "calm",
    text: "All required intake fields captured. Review source quotes and approve when ready.",
  };
}
