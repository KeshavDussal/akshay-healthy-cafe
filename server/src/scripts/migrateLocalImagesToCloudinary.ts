import "../env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getCloudinaryConfig, uploadProductImageToCloudinary } from "../lib/cloudinary.js";
import { prisma } from "../lib/prisma.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = path.resolve(__dirname, "../../../client/public/images");

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

async function main() {
  const config = getCloudinaryConfig();
  if (!config.configured) {
    throw new Error(
      "Cloudinary is not configured in server/.env. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET first."
    );
  }

  if (!fs.existsSync(IMAGES_DIR)) {
    throw new Error(`Local images directory not found: ${IMAGES_DIR}`);
  }

  const files = fs
    .readdirSync(IMAGES_DIR)
    .filter((f) => Boolean(MIME_BY_EXT[path.extname(f).toLowerCase()]))
    .sort();

  if (files.length === 0) {
    console.log("No local image files found in", IMAGES_DIR);
    return;
  }

  console.log(
    `Uploading ${files.length} local images to Cloudinary (${config.cloudName}/${config.folder})...`
  );

  const urlMap: Record<string, string> = {};

  for (const fileName of files) {
    const ext = path.extname(fileName).toLowerCase();
    const mime = MIME_BY_EXT[ext];
    const baseName = path.basename(fileName, ext);
    const fullPath = path.join(IMAGES_DIR, fileName);
    const base64 = fs.readFileSync(fullPath).toString("base64");
    const dataUri = `data:${mime};base64,${base64}`;

    const uploaded = await uploadProductImageToCloudinary(dataUri, {
      publicId: baseName,
      overwrite: true,
    });

    const localRoute = `/images/${fileName}`;
    urlMap[localRoute] = uploaded.imageUrl;
    console.log(`  Uploaded ${localRoute} -> ${uploaded.imageUrl}`);
  }

  let categoriesUpdated = 0;
  let productsUpdated = 0;
  let orderItemsUpdated = 0;

  for (const [localPath, cloudUrl] of Object.entries(urlMap)) {
    const [catRes, prodRes, orderItemRes] = await Promise.all([
      prisma.category.updateMany({
        where: { imageUrl: localPath },
        data: { imageUrl: cloudUrl },
      }),
      prisma.product.updateMany({
        where: { imageUrl: localPath },
        data: { imageUrl: cloudUrl },
      }),
      prisma.orderItem.updateMany({
        where: { imageUrl: localPath },
        data: { imageUrl: cloudUrl },
      }),
    ]);

    categoriesUpdated += catRes.count;
    productsUpdated += prodRes.count;
    orderItemsUpdated += orderItemRes.count;
  }

  console.log("Database update summary:");
  console.log(`  Categories updated : ${categoriesUpdated}`);
  console.log(`  Products updated   : ${productsUpdated}`);
  console.log(`  OrderItems updated : ${orderItemsUpdated}`);
  console.log("URL_MAP_JSON:" + JSON.stringify(urlMap));
}

main()
  .catch((err) => {
    console.error("Image migration failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
