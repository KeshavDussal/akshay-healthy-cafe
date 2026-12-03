import "./env.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

app.listen(port, "0.0.0.0", () => {
  console.log(`Akshav Healthy Cafe API listening on http://127.0.0.1:${port}`);
});
