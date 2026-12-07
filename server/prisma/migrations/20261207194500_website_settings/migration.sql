-- AlterTable
ALTER TABLE "OfferBanner"
  ADD COLUMN "ctaLabel" TEXT,
  ADD COLUMN "ctaUrl" TEXT,
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "WebsiteSettings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "cafeName" TEXT NOT NULL DEFAULT 'Akshav Healthy Cafe',
  "brandSubtitle" TEXT NOT NULL DEFAULT 'Home Cloud Kitchen',
  "tagline" TEXT NOT NULL DEFAULT 'Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.',
  "logoUrl" TEXT,
  "faviconUrl" TEXT,
  "heroBadgeText" TEXT NOT NULL DEFAULT 'Small-Batch Home Cloud Kitchen',
  "heroHeadline" TEXT NOT NULL DEFAULT 'Honest, wholesome food crafted fresh every morning.',
  "heroSubheadline" TEXT NOT NULL DEFAULT 'Zero maida, zero refined sugar, and zero shortcuts. From smashed avocado sourdough and millet-crust pizzas to A2 ghee-roasted makhana—prepared in our home kitchen and delivered warm to your door.',
  "contactPhone" TEXT NOT NULL DEFAULT '+91 79724 13759',
  "contactEmail" TEXT NOT NULL DEFAULT 'hello@akshavhealthycafe.com',
  "contactAddress" TEXT NOT NULL DEFAULT '12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
  "whatsappNumber" TEXT NOT NULL DEFAULT '+91 79724 13759',
  "instagramUrl" TEXT DEFAULT 'https://instagram.com',
  "facebookUrl" TEXT DEFAULT 'https://facebook.com',
  "youtubeUrl" TEXT DEFAULT 'https://youtube.com',
  "announcementEnabled" BOOLEAN NOT NULL DEFAULT false,
  "announcementType" TEXT NOT NULL DEFAULT 'INFO',
  "announcementText" TEXT,
  "announcementLinkLabel" TEXT,
  "announcementLinkUrl" TEXT,
  "internalAdminNotes" TEXT,
  "updatedByAdminId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "WebsiteSettings_pkey" PRIMARY KEY ("id")
);
