import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { createPushSender } from "./push.js";

const db = openDb(process.env.DB_FILE ?? "./dawai.sqlite");
const push = await createPushSender();
const app = createApp({ db, push });

const port = Number(process.env.PORT ?? 8787);
app.server().listen(port, () => console.log(`دوائي server on :${port}`));

// كل دقيقة: شوف مين فاتته جرعة
let running = false;
setInterval(async () => {
  if (running) return;
  running = true;
  try {
    const n = await app.tick();
    if (n) console.log(`تنبيهات جديدة: ${n}`);
  } catch (e) {
    console.error("tick failed", e);
  } finally {
    running = false;
  }
}, 60_000);
