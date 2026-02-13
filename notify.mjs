import admin from "firebase-admin";

const serviceAccount = JSON.parse(process.env.FIREBASE_SA_JSON);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

const today = new Date().toISOString().slice(0,10);

const eventsSnap = await db.collection("events")
.where("date","==",today)
.get();

if(eventsSnap.empty){
  console.log("No events today");
  process.exit(0);
}

for(const doc of eventsSnap.docs){
  const e = doc.data();

  const members = await db.collection("clubs")
    .doc(e.clubId)
    .collection("members")
    .where("status","==","yes")
    .get();

  const tokens = [];

  for(const m of members.docs){
    const u = await db.collection("users").doc(m.id).get();
    const data = u.data();
    if(data?.pushEnabled && data?.fcmToken){
      tokens.push(data.fcmToken);
    }
  }

  if(tokens.length===0) continue;

  await admin.messaging().sendEachForMulticast({
    tokens,
    notification:{
      title:"今日の予定",
      body:e.title
    }
  });

  console.log("sent:",tokens.length);
}
