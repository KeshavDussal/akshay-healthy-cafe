import "dotenv/config";
import {
  CouponDiscountType,
  DietType,
  ExpenseCategory,
  InventoryUnit,
  PrismaClient,
  RoleCode,
  StockMovementType,
  SubscriptionType,
} from "@prisma/client";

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

  // 3. Delivery Availability Config
  const defaultSlots = [
    {
      id: "ASAP",
      label: "Express / ASAP Delivery",
      windowText: "30–40 mins from order confirmation",
      sameDayOnly: true,
      isActive: true,
    },
    {
      id: "MORNING_08_10",
      label: "Morning Breakfast Slot",
      windowText: "08:00 AM – 10:00 AM",
      sameDayOnly: false,
      isActive: true,
    },
    {
      id: "LUNCH_12_14",
      label: "Midday Lunch Slot",
      windowText: "12:00 PM – 02:00 PM",
      sameDayOnly: false,
      isActive: true,
    },
    {
      id: "EVENING_16_18",
      label: "Evening Refreshments Slot",
      windowText: "04:00 PM – 06:00 PM",
      sameDayOnly: false,
      isActive: true,
    },
    {
      id: "DINNER_19_21",
      label: "Dinner Batch Slot",
      windowText: "07:00 PM – 09:30 PM",
      sameDayOnly: false,
      isActive: true,
    },
  ];

  await prisma.deliveryConfig.upsert({
    where: { id: "default" },
    update: {
      cafeName: "Akshav Healthy Cafe",
      tagline: "Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.",
      isDeliveryEnabled: true,
      isPickupEnabled: true,
      pickupAddress:
        "Akshav Home Kitchen, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
      serviceAreas: ["Indiranagar", "Koramangala", "HSR Layout", "Jayanagar", "MG Road"],
      servicePincodes: ["560038", "560034", "560102", "560041", "560001"],
      minOrderAmount: 199,
      deliveryFee: 35,
      freeDeliveryThreshold: 499,
      operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
      operatingHours: "7:30 AM – 10:30 PM Daily",
      deliverySlots: defaultSlots,
      estimatedDeliveryMins: "30–40 mins",
      whatsappNumber: "+91 79724 13759",
      isAcceptingOrders: true,
      closureReason: null,
    },
    create: {
      id: "default",
      cafeName: "Akshav Healthy Cafe",
      tagline: "Home-based cloud kitchen crafting zero-maida, zero-refined-sugar nourishment.",
      isDeliveryEnabled: true,
      isPickupEnabled: true,
      pickupAddress:
        "Akshav Home Kitchen, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
      serviceAreas: ["Indiranagar", "Koramangala", "HSR Layout", "Jayanagar", "MG Road"],
      servicePincodes: ["560038", "560034", "560102", "560041", "560001"],
      minOrderAmount: 199,
      deliveryFee: 35,
      freeDeliveryThreshold: 499,
      operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
      operatingHours: "7:30 AM – 10:30 PM Daily",
      deliverySlots: defaultSlots,
      estimatedDeliveryMins: "30–40 mins",
      whatsappNumber: "+91 79724 13759",
      isAcceptingOrders: true,
      closureReason: null,
    },
  });

  // 4. Categories
  const categoryDefs = [
    {
      name: "Healthy Breakfast",
      slug: "healthy-breakfast",
      description: "Cold-pressed olive oil sourdough toasts and morning protein bowls.",
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619131/akshav-cafe/products/hero-cafe.jpg",
      sortOrder: 1,
    },
    {
      name: "Healthy Pizza",
      slug: "healthy-pizza",
      description:
        "Stone-baked multigrain & millet sourdough crusts topped with fresh farm produce.",
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619132/akshav-cafe/products/pizza-classic.jpg",
      sortOrder: 2,
    },
    {
      name: "Healthy Shakes",
      slug: "healthy-shakes",
      description: "Thick, naturally sweetened smoothies blended with roasted nuts and seeds.",
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619134/akshav-cafe/products/shake-berry.jpg",
      sortOrder: 3,
    },
    {
      name: "Healthy Snacks",
      slug: "healthy-snacks",
      description: "Small-batch A2 ghee-roasted makhana and crunchy chana-coconut bites.",
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619136/akshav-cafe/products/snack-makhana.jpg",
      sortOrder: 4,
    },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categoryDefs) {
    const created = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
    categoryMap.set(cat.slug, created.id);
  }

  // 5. Products, Variants & Add-ons
  const productsData = [
    {
      slug: "avocado-toast",
      categorySlug: "healthy-breakfast",
      name: "Smashed Avocado Multigrain Toast",
      description:
        "Creamy Hass avocado whipped with cold-pressed lemon juice, toasted pumpkin seeds, and house chili oil over artisan multigrain sourdough.",
      ingredients: [
        "Hass Avocado",
        "Multigrain Sourdough",
        "Extra Virgin Olive Oil",
        "Pumpkin Seeds",
        "Microgreens",
        "Himalayan Pink Salt",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619131/akshav-cafe/products/hero-cafe.jpg",
      basePrice: 249,
      discountedPrice: 219,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: true,
      isBestseller: true,
      popularityScore: 98,
      dailyStockLimit: 25,
      prepTimeMins: 12,
      preparationNote:
        "Sourdough is hearth-toasted fresh to order; avocado mash is hand-whipped per batch with cold-pressed lemon.",
      calories: 320,
      proteinGrams: 11,
      variants: [
        { label: "2 pieces", price: 249, discountedPrice: 219, isDefault: true, sortOrder: 1 },
        { label: "4 pieces", price: 449, discountedPrice: 399, isDefault: false, sortOrder: 2 },
      ],
      addons: [
        { name: "Organic Poached Egg", price: 45, dietType: DietType.NON_VEG },
        { name: "Extra Feta & Cherry Tomatoes", price: 55, dietType: DietType.VEG },
        { name: "Roasted Chia & Flax Topping", price: 25, dietType: DietType.VEG },
      ],
    },
    {
      slug: "farmhouse-healthy-pizza",
      categorySlug: "healthy-pizza",
      name: "Farmhouse Whole-Wheat Pizza",
      description:
        "Zero-maida whole-wheat & ragi crust topped with slow-simmered San Marzano tomato passata, roasted bell peppers, zucchini, sweet corn, and light mozzarella.",
      ingredients: [
        "Whole-Wheat & Ragi Crust",
        "House Tomato Passata",
        "Bell Peppers",
        "Broccoli & Corn",
        "Low-Fat Mozzarella",
        "Fresh Basil",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619132/akshav-cafe/products/pizza-classic.jpg",
      basePrice: 329,
      discountedPrice: 289,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: false,
      isBestseller: true,
      popularityScore: 92,
      dailyStockLimit: 20,
      prepTimeMins: 22,
      preparationNote:
        "Stone-baked to order on fermented whole-wheat & ragi dough (zero maida, zero refined oil).",
      calories: 460,
      proteinGrams: 19,
      variants: [
        {
          label: "2 pieces (6-inch Personal)",
          price: 219,
          discountedPrice: 189,
          isDefault: false,
          sortOrder: 1,
        },
        {
          label: "4 pieces (9-inch Regular)",
          price: 329,
          discountedPrice: 289,
          isDefault: true,
          sortOrder: 2,
        },
      ],
      addons: [
        { name: "Extra Artisanal Mozzarella", price: 60, dietType: DietType.VEG },
        { name: "Black Olives & Jalapeños", price: 40, dietType: DietType.VEG },
        { name: "Cold-Pressed Garlic Herb Drizzle", price: 25, dietType: DietType.VEG },
      ],
    },
    {
      slug: "paneer-onion-healthy-pizza",
      categorySlug: "healthy-pizza",
      name: "Paneer & Caramelized Onion Pizza",
      description:
        "High-protein malai paneer cubes tossed in roasted cumin & oregano over our multigrain millet crust with crisp red onions and fresh coriander.",
      ingredients: [
        "Multigrain Millet Crust",
        "Fresh Malai Paneer",
        "Red Onions",
        "House Tomato Sauce",
        "Oregano & Chili Flakes",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619130/akshav-cafe/products/bowl-fresh.jpg",
      basePrice: 349,
      discountedPrice: 299,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: true,
      isBestseller: false,
      popularityScore: 84,
      dailyStockLimit: 18,
      prepTimeMins: 22,
      preparationNote:
        "High-protein malai paneer is pan-seared fresh with cold-pressed mustard oil before baking.",
      calories: 510,
      proteinGrams: 26,
      variants: [
        {
          label: "2 pieces (6-inch Personal)",
          price: 239,
          discountedPrice: 199,
          isDefault: false,
          sortOrder: 1,
        },
        {
          label: "4 pieces (9-inch Regular)",
          price: 349,
          discountedPrice: 299,
          isDefault: true,
          sortOrder: 2,
        },
      ],
      addons: [
        { name: "Extra 50g Grilled Paneer", price: 65, dietType: DietType.VEG },
        { name: "Roasted Garlic Dip", price: 30, dietType: DietType.VEG },
      ],
    },
    {
      slug: "chicken-healthy-pizza",
      categorySlug: "healthy-pizza",
      name: "Herb-Grilled Chicken Sourdough Pizza",
      description:
        "Lean rosemary-grilled chicken breast, pickled red onions, cherry tomatoes, and fresh cilantro over a thin fermented whole-grain crust.",
      ingredients: [
        "Fermented Whole-Grain Crust",
        "Grilled Chicken Breast",
        "Red Onions",
        "Fresh Cilantro",
        "Light Mozzarella",
        "Smoked Paprika",
      ],
      dietType: DietType.NON_VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619133/akshav-cafe/products/pizza-farmhouse.jpg",
      basePrice: 389,
      discountedPrice: 349,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: false,
      isBestseller: true,
      popularityScore: 90,
      dailyStockLimit: 15,
      prepTimeMins: 24,
      preparationNote:
        "Lean chicken breast is herb-grilled fresh to order and baked on our 24-hour fermented whole-grain base.",
      calories: 540,
      proteinGrams: 34,
      variants: [
        {
          label: "2 pieces (6-inch Personal)",
          price: 269,
          discountedPrice: 239,
          isDefault: false,
          sortOrder: 1,
        },
        {
          label: "4 pieces (9-inch Regular)",
          price: 389,
          discountedPrice: 349,
          isDefault: true,
          sortOrder: 2,
        },
      ],
      addons: [
        { name: "Double Chicken Topping", price: 85, dietType: DietType.NON_VEG },
        { name: "Jalapeño & Mint Yogurt Dip", price: 35, dietType: DietType.VEG },
      ],
    },
    {
      slug: "banana-peanut-butter-dryfruit-shake",
      categorySlug: "healthy-shakes",
      name: "Banana Peanut Butter Dryfruit Shake",
      description:
        "Velvety pre/post-workout shake blended with ripe Elaichi bananas, house-ground unsweetened peanut butter, soaked almonds, walnuts, and Medjool dates.",
      ingredients: [
        "Ripe Banana",
        "Unsweetened Peanut Butter",
        "Soaked Almonds & Walnuts",
        "Medjool Dates",
        "A2 Milk / Almond Milk",
        "Roasted Chia Seeds",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619133/akshav-cafe/products/shake-banana.jpg",
      basePrice: 199,
      discountedPrice: 179,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: true,
      isBestseller: true,
      popularityScore: 95,
      dailyStockLimit: 30,
      prepTimeMins: 8,
      preparationNote:
        "Blended chilled without ice dilution, refined sugar, or thickeners — naturally sweetened with Medjool dates.",
      calories: 380,
      proteinGrams: 18,
      variants: [
        { label: "300ml Regular", price: 199, discountedPrice: 179, isDefault: true, sortOrder: 1 },
        {
          label: "450ml Protein Large",
          price: 269,
          discountedPrice: 239,
          isDefault: false,
          sortOrder: 2,
        },
      ],
      addons: [
        { name: "Switch to Almond Milk (Dairy-Free)", price: 40, dietType: DietType.VEG },
        { name: "1 Scoop Unflavored Whey Protein", price: 75, dietType: DietType.VEG },
        { name: "Extra Roasted Dryfruit Garnish", price: 45, dietType: DietType.VEG },
      ],
    },
    {
      slug: "ghee-roasted-makhana",
      categorySlug: "healthy-snacks",
      name: "A2 Ghee Roasted Makhana",
      description:
        "Hand-picked Mithila fox nuts slow-roasted in pure Bilona A2 cow ghee with cracked Tellicherry black pepper and Himalayan pink salt. Light, crisp, and zero palm oil.",
      ingredients: [
        "Organic Phool Makhana",
        "Bilona A2 Cow Ghee",
        "Himalayan Pink Salt",
        "Cracked Black Pepper",
        "Roasted Cumin",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619136/akshav-cafe/products/snack-makhana.jpg",
      basePrice: 149,
      discountedPrice: 129,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: false,
      isBestseller: true,
      popularityScore: 89,
      dailyStockLimit: 40,
      prepTimeMins: 10,
      preparationNote:
        "Small-batch slow-roasted in pure Bilona A2 cow ghee in iron kadhai and packed airtight for crispness.",
      calories: 180,
      proteinGrams: 6,
      variants: [
        { label: "50g", price: 149, discountedPrice: 129, isDefault: true, sortOrder: 1 },
        { label: "100g", price: 279, discountedPrice: 239, isDefault: false, sortOrder: 2 },
        {
          label: "250g Family Jar",
          price: 629,
          discountedPrice: 549,
          isDefault: false,
          isAvailable: false,
          sortOrder: 3,
        },
      ],
      addons: [
        { name: "Peri-Peri Herb Dusting", price: 15, dietType: DietType.VEG },
        { name: "Glass Jar Gift Packaging", price: 40, dietType: DietType.VEG },
      ],
    },
    {
      slug: "chana-coconut-snacks",
      categorySlug: "healthy-snacks",
      name: "Roasted Chana & Toasted Coconut Mix",
      description:
        "Crunchy dry-roasted Bengal gram tossed with crisp cold-pressed coconut chips, curry leaves, roasted sesame, and mild jaggery-spice glaze.",
      ingredients: [
        "Dry-Roasted Chana",
        "Toasted Coconut Chips",
        "Fresh Curry Leaves",
        "White Sesame Seeds",
        "Rock Salt & Turmeric",
      ],
      dietType: DietType.VEG,
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619137/akshav-cafe/products/snack-popped.jpg",
      basePrice: 139,
      discountedPrice: 119,
      isActive: true,
      isAvailable: true,
      isTodaysSpecial: false,
      isBestseller: false,
      popularityScore: 76,
      dailyStockLimit: 35,
      prepTimeMins: 10,
      preparationNote:
        "Dry-roasted daily with fresh curry leaves and sesame; sealed warm-free to stay crunchy.",
      calories: 210,
      proteinGrams: 11,
      variants: [
        { label: "50g", price: 139, discountedPrice: 119, isDefault: true, sortOrder: 1 },
        { label: "100g", price: 259, discountedPrice: 219, isDefault: false, sortOrder: 2 },
      ],
      addons: [
        { name: "Extra Roasted Peanuts (25g)", price: 25, dietType: DietType.VEG },
        { name: "Resealable Kraft Travel Pouch", price: 20, dietType: DietType.VEG },
      ],
    },
  ];

  for (const item of productsData) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) continue;

    const existing = await prisma.product.findUnique({ where: { slug: item.slug } });
    if (existing) {
      await prisma.product.update({
        where: { id: existing.id },
        data: {
          category: { connect: { id: categoryId } },
          name: item.name,
          description: item.description,
          ingredients: item.ingredients,
          dietType: item.dietType,
          imageUrl: item.imageUrl,
          basePrice: item.basePrice,
          discountedPrice: item.discountedPrice,
          isActive: item.isActive,
          isAvailable: item.isAvailable,
          isTodaysSpecial: item.isTodaysSpecial,
          isBestseller: item.isBestseller,
          popularityScore: item.popularityScore,
          dailyStockLimit: item.dailyStockLimit,
          prepTimeMins: item.prepTimeMins,
          preparationNote: item.preparationNote,
          calories: item.calories,
          proteinGrams: item.proteinGrams,
        },
      });

      for (const variant of item.variants) {
        const existingVariant = await prisma.productVariant.findFirst({
          where: { productId: existing.id, label: variant.label },
        });
        if (!existingVariant) {
          await prisma.productVariant.create({
            data: {
              productId: existing.id,
              ...variant,
            },
          });
        }
      }
    } else {
      await prisma.product.create({
        data: {
          categoryId,
          slug: item.slug,
          name: item.name,
          description: item.description,
          ingredients: item.ingredients,
          dietType: item.dietType,
          imageUrl: item.imageUrl,
          basePrice: item.basePrice,
          discountedPrice: item.discountedPrice,
          isActive: item.isActive,
          isAvailable: item.isAvailable,
          isTodaysSpecial: item.isTodaysSpecial,
          isBestseller: item.isBestseller,
          popularityScore: item.popularityScore,
          dailyStockLimit: item.dailyStockLimit,
          prepTimeMins: item.prepTimeMins,
          preparationNote: item.preparationNote,
          calories: item.calories,
          proteinGrams: item.proteinGrams,
          variants: { create: item.variants },
          addons: { create: item.addons },
        },
      });
    }
  }

  // 6. Active Offers & Discounts
  const offers = [
    {
      code: "AKSHAV15",
      title: "15% Off Your First Healthy Order",
      subtitle: "Valid on orders above ₹299 across Breakfast, Pizzas & Shakes",
      discountLabel: "15% OFF",
      sortOrder: 1,
    },
    {
      code: "SNACKPACK",
      title: "Save ₹60 on Twin 100g Snack Jars",
      subtitle: "Mix & match Ghee Roasted Makhana and Chana Coconut Snacks",
      discountLabel: "FLAT ₹60 OFF",
      sortOrder: 2,
    },
    {
      code: "FREEDEL",
      title: "Complimentary Home Delivery",
      subtitle: "Automatic free delivery on all fresh kitchen orders above ₹499",
      discountLabel: "FREE DELIVERY",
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

  // 7. Customer Reviews (idempotent reset on empty)
  const reviewCount = await prisma.customerReview.count();
  if (reviewCount === 0) {
    await prisma.customerReview.createMany({
      data: [
        {
          customerName: "Priya Nair",
          location: "Indiranagar",
          rating: 5,
          comment:
            "Finally a healthy pizza that doesn't feel soggy or heavy! The Paneer & Onion pizza on millet crust arrived piping hot in 28 minutes.",
          productOrdered: "Paneer & Caramelized Onion Pizza",
          isFeatured: true,
        },
        {
          customerName: "Siddharth Rao",
          location: "Koramangala",
          rating: 5,
          comment:
            "I order the Banana Peanut Butter Dryfruit Shake and Ghee Roasted Makhana every week. Clean ingredients, no sugar crash, and feels homemade.",
          productOrdered: "Banana Peanut Butter Dryfruit Shake",
          isFeatured: true,
        },
        {
          customerName: "Neha Kulkarni",
          location: "HSR Layout",
          rating: 5,
          comment:
            "The Smashed Avocado Toast is crisp even after delivery because of how thoughtfully they pack the toppings separately. My morning staple!",
          productOrdered: "Smashed Avocado Multigrain Toast",
          isFeatured: true,
        },
      ],
    });
  }

  // 8. Initial Kitchen Inventory Ingredients (idempotent on slug)
  const initialIngredients = [
    {
      name: "Avocado",
      slug: "avocado",
      category: "Produce",
      unit: InventoryUnit.PIECES,
      currentStock: 18,
      minThreshold: 6,
      costPerUnit: 85,
      supplierName: "FreshRoots Organic Produce",
    },
    {
      name: "Wheat Flour",
      slug: "wheat-flour",
      category: "Grains & Flours",
      unit: InventoryUnit.KILOGRAMS,
      currentStock: 12,
      minThreshold: 3,
      costPerUnit: 68,
      supplierName: "Deccan Stone-Ground Mills",
    },
    {
      name: "Paneer",
      slug: "paneer",
      category: "Dairy & Protein",
      unit: InventoryUnit.GRAMS,
      currentStock: 2500,
      minThreshold: 800,
      costPerUnit: 1,
      supplierName: "Malnad A2 Dairy Collective",
    },
    {
      name: "Peanut Butter",
      slug: "peanut-butter",
      category: "Pantry & Spreads",
      unit: InventoryUnit.GRAMS,
      currentStock: 1800,
      minThreshold: 500,
      costPerUnit: 1,
      supplierName: "PureNut Artisanal Roasters",
    },
    {
      name: "Makhana",
      slug: "makhana",
      category: "Snacks & Seeds",
      unit: InventoryUnit.GRAMS,
      currentStock: 1500,
      minThreshold: 500,
      costPerUnit: 2,
      supplierName: "Bihar Lotus Seed Co.",
    },
    {
      name: "Cold-Pressed Olive Oil",
      slug: "cold-pressed-olive-oil",
      category: "Pantry & Spreads",
      unit: InventoryUnit.MILLILITERS,
      currentStock: 2000,
      minThreshold: 500,
      costPerUnit: 2,
      supplierName: "Mediterranean Pantry Co.",
    },
    {
      name: "Sourdough Bread Loaves",
      slug: "sourdough-bread-loaves",
      category: "Bakery",
      unit: InventoryUnit.PIECES,
      currentStock: 4,
      minThreshold: 5,
      costPerUnit: 140,
      supplierName: "Indiranagar Hearth Bakery",
    },
  ];

  for (const ing of initialIngredients) {
    const existing = await prisma.ingredient.findUnique({ where: { slug: ing.slug } });
    if (!existing) {
      const created = await prisma.ingredient.create({ data: ing });
      await prisma.stockMovement.create({
        data: {
          ingredientId: created.id,
          type: StockMovementType.ADDITION,
          quantityDelta: ing.currentStock,
          balanceAfter: ing.currentStock,
          unitCost: ing.costPerUnit,
          totalCost: Math.round(ing.currentStock * ing.costPerUnit),
          supplierName: ing.supplierName,
          reason: "Initial kitchen pantry stock setup",
        },
      });
    }
  }

  // 9. Promotional Coupons (idempotent upsert, aligned with OfferBanners)
  const snackProducts = await prisma.product.findMany({
    where: {
      slug: { in: ["ghee-roasted-makhana", "chana-coconut-snacks"] },
    },
    select: { id: true, slug: true },
  });

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const ninetyDaysLater = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const initialCoupons = [
    {
      code: "AKSHAV15",
      title: "15% Off Your First Healthy Order",
      description: "Welcome offer valid on orders ₹299+ up to ₹120 discount.",
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 15,
      maxDiscountAmount: 120,
      minOrderAmount: 299,
      isFirstOrderOnly: true,
      usageLimit: 500,
      perUserLimit: 1,
      startsAt: sevenDaysAgo,
      expiresAt: ninetyDaysLater,
      isActive: true,
      isStackable: false,
      productIds: [] as string[],
    },
    {
      code: "SNACKPACK",
      title: "Flat ₹60 Off Healthy Snack Jars",
      description: "Applicable on Ghee Roasted Makhana & Chana Coconut Snacks orders ₹199+.",
      discountType: CouponDiscountType.FLAT,
      discountValue: 60,
      maxDiscountAmount: 60,
      minOrderAmount: 199,
      isFirstOrderOnly: false,
      usageLimit: 250,
      perUserLimit: 3,
      startsAt: sevenDaysAgo,
      expiresAt: ninetyDaysLater,
      isActive: true,
      isStackable: false,
      productIds: snackProducts.map((p) => p.id),
    },
    {
      code: "HEALTHY50",
      title: "Flat ₹50 Off Storewide Orders",
      description: "Save ₹50 on all healthy pizzas, breakfasts & shakes above ₹399.",
      discountType: CouponDiscountType.FLAT,
      discountValue: 50,
      maxDiscountAmount: 50,
      minOrderAmount: 399,
      isFirstOrderOnly: false,
      usageLimit: null,
      perUserLimit: 5,
      startsAt: sevenDaysAgo,
      expiresAt: ninetyDaysLater,
      isActive: true,
      isStackable: false,
      productIds: [] as string[],
    },
  ];

  for (const c of initialCoupons) {
    const existingCoupon = await prisma.coupon.findUnique({ where: { code: c.code } });
    if (!existingCoupon) {
      const { productIds, ...couponData } = c;
      await prisma.coupon.create({
        data: {
          ...couponData,
          applicableProducts:
            productIds.length > 0
              ? {
                  create: productIds.map((productId) => ({ productId })),
                }
              : undefined,
        },
      });
    }
  }

  // 10. Recurring Food Subscription Packages (idempotent seed)
  const initialSubscriptionPackages = [
    {
      name: "Weekly Snack Subscription",
      slug: "weekly-snack-subscription",
      type: SubscriptionType.WEEKLY_SNACK,
      badgeText: "3x/Week Crunch",
      description:
        "Freshly roasted zero-maida, palm-oil-free snack jars delivered thrice weekly for guilt-free 4 PM cravings.",
      price: 599,
      compareAtPrice: 699,
      durationDays: 7,
      deliveriesPerCycle: 3,
      includedItems: [
        "Ghee Roasted Makhana (100g jar)",
        "Chana Coconut Crunch Snacks (100g pack)",
        "Roasted Seed & Trail Nut Mix (75g)",
      ],
      defaultDeliveryDays: ["MON", "WED", "FRI"],
      defaultDeliverySlot: "EVENING_16_18",
      imageUrl: "/images/cat-healthy-snacks.jpg",
      sortOrder: 1,
      isActive: true,
    },
    {
      name: "Monthly Healthy Snack Package",
      slug: "monthly-healthy-snack-package",
      type: SubscriptionType.MONTHLY_SNACK,
      badgeText: "Best Value",
      description:
        "A full 30-day pantry refresh with rotating small-batch foxnuts, chana snacks, and dry-fruit bites delivered 3 times a week.",
      price: 2199,
      compareAtPrice: 2699,
      durationDays: 30,
      deliveriesPerCycle: 12,
      includedItems: [
        "12 Curated Snack Drops across 4 weeks",
        "Ghee Roasted Makhana & Peri-Peri Foxnuts",
        "Chana Coconut & Jaggery Crunch Packs",
        "Priority Kitchen Batch Prep",
      ],
      defaultDeliveryDays: ["MON", "WED", "FRI"],
      defaultDeliverySlot: "EVENING_16_18",
      imageUrl: "/images/cat-healthy-snacks.jpg",
      sortOrder: 2,
      isActive: true,
    },
    {
      name: "Weekly Breakfast Package",
      slug: "weekly-breakfast-package",
      type: SubscriptionType.WEEKLY_BREAKFAST,
      badgeText: "Morning Fresh",
      description:
        "Nutritious Monday–Friday morning breakfast boxes crafted fresh at dawn with sourdough, paneer, sprouts & cold-pressed shakes.",
      price: 949,
      compareAtPrice: 1149,
      durationDays: 7,
      deliveriesPerCycle: 5,
      includedItems: [
        "Smashed Avocado Sourdough Toast",
        "Banana Peanut Butter Dryfruit Shake",
        "Protein-Rich Sprout & Paneer Bowl",
        "Zero-sugar Overnight Millet Jar",
      ],
      defaultDeliveryDays: ["MON", "TUE", "WED", "THU", "FRI"],
      defaultDeliverySlot: "MORNING_08_10",
      imageUrl: "/images/cat-healthy-breakfast.jpg",
      sortOrder: 3,
      isActive: true,
    },
  ];

  for (const pkg of initialSubscriptionPackages) {
    const existingPkg = await prisma.subscriptionPackage.findUnique({ where: { slug: pkg.slug } });
    if (!existingPkg) {
      await prisma.subscriptionPackage.create({ data: pkg });
    } else if (existingPkg.defaultDeliverySlot === "EVENING_04_06") {
      await prisma.subscriptionPackage.update({
        where: { id: existingPkg.id },
        data: { defaultDeliverySlot: pkg.defaultDeliverySlot },
      });
    }
  }

  // 11. Starter Business Expenses & Product Cost Profiles (idempotent seed)
  const formatIstDateOffset = (daysOffset: number) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() + daysOffset * 86400000));

  const existingExpenseCount = await prisma.businessExpense.count();
  if (existingExpenseCount === 0) {
    await prisma.businessExpense.createMany({
      data: [
        {
          title: "Hass Avocados & Sourdough Harvest",
          category: ExpenseCategory.INGREDIENTS,
          amount: 1850,
          expenseDate: formatIstDateOffset(-2),
          description: "Weekly fresh avocado and microgreens supply for morning kitchen batch",
          vendorName: "Nandi Organic Farms",
          paymentMethod: "UPI",
          receiptReference: "INV-NOF-2409",
        },
        {
          title: "Kraft Pizza Boxes & Sealed Snack Jars",
          category: ExpenseCategory.PACKAGING,
          amount: 1200,
          expenseDate: formatIstDateOffset(-3),
          description: "250 biodegradable 9-inch pizza sleeves and tamper-evident jars",
          vendorName: "GreenPack Bengaluru",
          paymentMethod: "BANK_TRANSFER",
          receiptReference: "GP-8831",
        },
        {
          title: "Kitchen Cooking Gas & Prep Utilities",
          category: ExpenseCategory.PREPARATION,
          amount: 950,
          expenseDate: formatIstDateOffset(-1),
          description: "Refill cylinder & slow-roast prep power allocation",
          vendorName: "Indiranagar Gas Agency",
          paymentMethod: "UPI",
          receiptReference: "GAS-5102",
        },
        {
          title: "Local Rider Fuel & Delivery Payout",
          category: ExpenseCategory.DELIVERY,
          amount: 720,
          expenseDate: formatIstDateOffset(0),
          description: "Evening batch rider settlement across Indiranagar & Koramangala",
          vendorName: "Kitchen Rider Fleet",
          paymentMethod: "CASH",
          receiptReference: "RIDER-DAILY-01",
        },
      ],
    });
  }

  const starterCostProfiles: Record<
    string,
    {
      ingredientCost: number;
      packagingCost: number;
      preparationCost: number;
      deliveryAllocation: number;
      otherCost: number;
      notes: string;
    }
  > = {
    "avocado-toast": {
      ingredientCost: 78,
      packagingCost: 14,
      preparationCost: 16,
      deliveryAllocation: 18,
      otherCost: 6,
      notes: "2-piece sourdough portion baseline",
    },
    "farmhouse-healthy-pizza": {
      ingredientCost: 98,
      packagingCost: 18,
      preparationCost: 22,
      deliveryAllocation: 20,
      otherCost: 8,
      notes: "Whole-wheat 4-piece stone-baked base",
    },
    "paneer-onion-healthy-pizza": {
      ingredientCost: 112,
      packagingCost: 18,
      preparationCost: 24,
      deliveryAllocation: 20,
      otherCost: 8,
      notes: "Malai paneer + whole-wheat crust",
    },
    "chicken-healthy-pizza": {
      ingredientCost: 128,
      packagingCost: 18,
      preparationCost: 26,
      deliveryAllocation: 20,
      otherCost: 10,
      notes: "Herb-marinated chicken breast fillet",
    },
    "banana-peanut-butter-dryfruit-shake": {
      ingredientCost: 58,
      packagingCost: 16,
      preparationCost: 10,
      deliveryAllocation: 15,
      otherCost: 5,
      notes: "Glass/PLA sealed bottle + dry fruits",
    },
    "ghee-roasted-makhana": {
      ingredientCost: 46,
      packagingCost: 12,
      preparationCost: 9,
      deliveryAllocation: 10,
      otherCost: 4,
      notes: "50g jar roasted in A2 bilona ghee",
    },
    "chana-coconut-snacks": {
      ingredientCost: 38,
      packagingCost: 12,
      preparationCost: 8,
      deliveryAllocation: 10,
      otherCost: 4,
      notes: "50g pouch slow-toasted coconut mix",
    },
  };

  const allProducts = await prisma.product.findMany({
    where: { slug: { in: Object.keys(starterCostProfiles) } },
    select: { id: true, slug: true },
  });

  for (const prod of allProducts) {
    const profile = starterCostProfiles[prod.slug];
    if (profile) {
      await prisma.productCostProfile.upsert({
        where: { productId: prod.id },
        update: {},
        create: {
          productId: prod.id,
          ...profile,
        },
      });
    }
  }

  // 12. Loyalty & Referral Configuration (idempotent upsert)
  await prisma.loyaltyConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      isLoyaltyEnabled: true,
      isReferralsEnabled: true,
      pointsPerHundredInr: 5,
      pointValueInr: 1,
      minOrderForEarning: 199,
      minPointsToRedeem: 25,
      maxRedemptionPct: 25,
      maxRedeemPointsPerOrder: 500,
      referrerBonusPoints: 100,
      refereeBonusPoints: 50,
      minRefereeOrderAmount: 249,
      maxReferralsPerUser: 25,
    },
  });

  // 13. Website & Business Settings (idempotent upsert)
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
