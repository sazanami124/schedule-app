const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

// JSTの日付文字列 YYYY-MM-DD を作る
function toJSTDateStr(date = new Date()) {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(jst.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// 毎日 朝5時（日本時間）に実行
exports.notifyTodayParticipants = functions.pubsub
  .schedule("0 5 * * *")
  .timeZone("Asia/Tokyo")
  .onRun(async () => {
    const today = toJSTDateStr();
    const db = admin.firestore();

    // 今日の予定を取得
    const eventsSnap = await db
      .collectionGroup("events")
      .where("date", "==", today)
      .get();

    if (eventsSnap.empty) {
      console.log("今日の予定なし:", today);
      return null;
    }

    for (const eventDoc of eventsSnap.docs) {
      const event = eventDoc.data();
      const clubId = eventDoc.ref.parent.parent?.id;
      if (!clubId) continue;

      const responsesSnap = await db
        .collection("clubs")
        .doc(clubId)
        .collection("events")
        .doc(eventDoc.id)
        .collection("responses")
        .where("status", "==", "yes")
        .get();

      if (responsesSnap.empty) continue;

      const tokens = [];

      for (const r of responsesSnap.docs) {
        const uid = r.id;
        const userSnap = await db.collection("users").doc(uid).get();
        if (!userSnap.exists) continue;

        const u = userSnap.data();
        if (u.pushEnabled !== true) continue;
        if (!u.fcmToken) continue;

        tokens.push(u.fcmToken);
      }

      if (tokens.length === 0) continue;

      const title = "今日の予定";
      const body = event.title
        ? `今日は「${event.title}」があります`
        : "今日は予定があります";

      // 500件ずつ送信
      for (let i = 0; i < tokens.length; i += 500) {
        await admin.messaging().sendEachForMulticast({
          tokens: tokens.slice(i, i + 500),
          notification: { title, body },
        });
      }
    }

    return null;
  });
