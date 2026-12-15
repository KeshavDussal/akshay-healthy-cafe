import "dotenv/config";
import { PrismaClient, RoleCode } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Akshav Healthy Cafe database...");

  // 1. RBAC Permissions (expandable without rebuilding)
  const permissionDefs = [
    { key: "admin:access", description: "Access owner/admin dashboard and admin APIs" },
    { key: "menu:read", description: "View public menu and product catalog" },
    { key: "menu:write", description: "Create, edit, and toggle products & categories" },
    { key: "orders:create", description: "Place food and subscription orders" },
    { key: "orders:read_own", description: "Track and view own orders" },
    { key: "orders:manage", description: "Accept, prepare, dispatch, and refund orders" },
    { key: "inventory:manage", description: "Manage ingredient stock and wastage" },
    { key: "delivery:manage", description: "Configure delivery zones, hours, and fees" },
    { key: "users:manage", description: "Manage customer accounts, roles, and permissions" },
    { key: "reports:view", description: "Access sales, profit margin, and P&L reports" },
  ];

  const permissions = new Map<string, string>();
  for (const perm of permissionDefs) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: { description: perm.description },
      create: perm,
    });
    permissions.set(perm.key, record.id);
  }

  // 2. RBAC Roles (Active: CUSTOMER, ADMIN | Future-ready: KITCHEN_STAFF, DELIVERY_EXECUTIVE)
  const roleDefs: {
    code: RoleCode;
    name: string;
    description: string;
    isActive: boolean;
    permKeys: string[];
  }[] = [
    {
      code: RoleCode.CUSTOMER,
      name: "Customer",
      description: "Places and tracks orders, subscriptions, and party bookings",
      isActive: true,
      permKeys: ["menu:read", "orders:create", "orders:read_own"],
    },
    {
      code: RoleCode.ADMIN,
      name: "Owner / Admin",
      description: "Full control over menu, orders, inventory, delivery, and reports",
      isActive: true,
      permKeys: permissionDefs.map((p) => p.key),
    },
    {
      code: RoleCode.KITCHEN_STAFF,
      name: "Kitchen Staff",
      description: "Future role for kitchen preparation and stock updates",
      isActive: false,
      permKeys: ["menu:read", "orders:manage", "inventory:manage"],
    },
    {
      code: RoleCode.DELIVERY_EXECUTIVE,
      name: "Delivery Executive",
      description: "Future role for last-mile delivery dispatch and status updates",
      isActive: false,
      permKeys: ["orders:manage"],
    },
  ];

  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description, isActive: r.isActive },
      create: { code: r.code, name: r.name, description: r.description, isActive: r.isActive },
    });

    for (const key of r.permKeys) {
      const permId = permissions.get(key);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  // 3. Active Offers & Discounts
  await prisma.offerBanner.updateMany({
    where: { code: "SNACKPACK" },
    data: { isActive: false },
  });

  const offers = [
    {
      code: "XMAS20",
      title: "Christmas Healthy Feast — 20% Off",
      subtitle:
        "Celebrate clean eating this holiday season across whole-wheat pizzas, avocado sourdough, and smoothies on orders ₹349+ (up to ₹150 off).",
      discountLabel: "CHRISTMAS SPECIAL · 20% OFF",
      ctaLabel: "Order Festive Menu",
      ctaUrl: "/menu",
      imageUrl: "/images/offer-christmas.jpg",
      isActive: true,
      sortOrder: 1,
    },
    {
      code: "AKSHAV15",
      title: "15% Off Your First Order",
      subtitle: "Valid on orders ₹299+ across Breakfast, Pizzas & Smoothies (up to ₹120 off).",
      discountLabel: "FIRST ORDER · 15% OFF",
      ctaLabel: "Explore Menu",
      ctaUrl: "/menu",
      imageUrl: null,
      isActive: true,
      sortOrder: 2,
    },
    {
      code: "FREEDEL",
      title: "Complimentary Home Delivery",
      subtitle: "Free doorstep delivery applied automatically on all kitchen orders ₹499+.",
      discountLabel: "FREE DELIVERY",
      ctaLabel: "Start Ordering",
      ctaUrl: "/menu",
      imageUrl: null,
      isActive: true,
      sortOrder: 3,
    },
  ];

  for (const offer of offers) {
    await prisma.offerBanner.upsert({
      where: { code: offer.code },
      update: offer,
      create: offer,
    });
  }

  // 4. Smoke-test storefront data (idempotent upsert)
  const breakfastCategory = await prisma.category.upsert({
    where: { slug: "breakfast" },
    update: {
      name: "Breakfast",
      description: "Fresh breakfast bowls and sourdough.",
      isActive: true,
      sortOrder: 1,
    },
    create: {
      name: "Breakfast",
      slug: "breakfast",
      description: "Fresh breakfast bowls and sourdough.",
      isActive: true,
      sortOrder: 1,
    },
  });

  await prisma.product.upsert({
    where: { slug: "avocado-toast" },
    update: {
      categoryId: breakfastCategory.id,
      name: "Smashed Avocado Sourdough",
      description: "Smashed avocado on toasted sourdough.",
      ingredients: ["avocado", "sourdough", "lemon"],
      imageUrl: "/images/avocado-toast.jpg",
      basePrice: 249,
      isActive: true,
      isAvailable: true,
      isBestseller: true,
    },
    create: {
      categoryId: breakfastCategory.id,
      name: "Smashed Avocado Sourdough",
      slug: "avocado-toast",
      description: "Smashed avocado on toasted sourdough.",
      ingredients: ["avocado", "sourdough", "lemon"],
      imageUrl: "/images/avocado-toast.jpg",
      basePrice: 249,
      isActive: true,
      isAvailable: true,
      isBestseller: true,
    },
  });

  // 5. Website & Business Settings (idempotent upsert)
  await prisma.websiteSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      cafeName: "Akshav Healthy Cafe",
      brandSubtitle: "Home Cloud Kitchen",
      tagline: "Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.",
      heroBadgeText: "Small-Batch Home Cloud Kitchen",
      heroHeadline: "Honest, wholesome food crafted fresh every morning.",
      heroSubheadline:
        "Zero maida, zero refined sugar, and zero shortcuts. From smashed avocado sourdough and millet-crust pizzas to A2 ghee-roasted makhana—prepared in our home kitchen and delivered warm to your door.",
      contactPhone: "+91 79724 13759",
      contactEmail: "hello@akshavhealthycafe.com",
      contactAddress: "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
      whatsappNumber: "+91 79724 13759",
      instagramUrl: "https://instagram.com",
      facebookUrl: "https://facebook.com",
      youtubeUrl: "https://youtube.com",
      announcementEnabled: false,
      announcementType: "INFO",
    },
  });

  console.log("Seed completed successfully!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
