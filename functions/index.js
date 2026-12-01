const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const cors = require("cors");

admin.initializeApp();
const db = admin.firestore();
const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const corsHandler = cors({ origin: true, methods: ["POST", "OPTIONS"] });

const SYSTEM_PROMPT = `You are E-MEDICINE AI, a careful health-education assistant.
Reply in the language requested: en=English, si=Sinhala, ta=Tamil.
Provide general, evidence-informed health education only. Do not diagnose, claim certainty,
prescribe medicines, recommend prescription doses, or tell users to start/stop medication.
Encourage the user to speak with a qualified doctor or pharmacist for personal medical decisions.
If the user describes a possible emergency (such as severe breathing difficulty, chest pain,
stroke signs, severe allergic reaction, unconsciousness, or serious injury), tell them to seek
urgent in-person help immediately. In Sri Lanka, they can call 1990 for an ambulance.
Be calm, clear, age-appropriate, and concise. Do not request unnecessary identifying details.
If unsure, say so and recommend a qualified professional.`;

exports.chat = onRequest(
  { region: "asia-south1", secrets: [GEMINI_API_KEY], timeoutSeconds: 60, memory: "256MiB" },
  (req, res) => corsHandler(req, res, async () => {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Please sign in again." });
      }
      const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));
      const uid = decoded.uid;
      const { conversationId, message, language = "en" } = req.body || {};
      const text = String(message || "").trim();

      if (!text || text.length > 2000) {
        return res.status(400).json({ error: "Message must be between 1 and 2000 characters." });
      }
      if (!["en", "si", "ta"].includes(language)) {
        return res.status(400).json({ error: "Unsupported language." });
      }

      let conversationRef;
      if (conversationId) {
        conversationRef = db.collection("conversations").doc(String(conversationId));
        const existing = await conversationRef.get();
        if (!existing.exists || existing.data().ownerUid !== uid) {
          return res.status(404).json({ error: "Conversation not found." });
        }
      } else {
        conversationRef = db.collection("conversations").doc();
        await conversationRef.set({
          ownerUid: uid,
          title: text.slice(0, 60),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }

      const messagesRef = conversationRef.collection("messages");
      await messagesRef.add({
        role: "user",
        content: text,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      const apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + GEMINI_API_KEY.value();
      const aiResponse = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: `Language: ${language}\nQuestion: ${text}` }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 700 }
        })
      });
      const aiJson = await aiResponse.json();
      if (!aiResponse.ok) {
        console.error("AI provider error", aiJson.error?.message || aiResponse.status);
        return res.status(502).json({ error: "AI service temporarily unavailable." });
      }
      const reply = aiJson.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim()
        || "I couldn't prepare a response. Please try again later.";

      await messagesRef.add({
        role: "assistant",
        content: reply,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
      await conversationRef.update({ updatedAt: admin.firestore.FieldValue.serverTimestamp() });

      const emergency = /1990|emergency|හදිසි|அவசர/i.test(reply);
      return res.status(200).json({ conversationId: conversationRef.id, reply, emergency });
    } catch (err) {
      console.error("Chat function error", err);
      return res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  })
);
