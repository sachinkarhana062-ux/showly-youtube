import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Category } from "@/types";

export const CURATED_CATEGORIES: Category[] = [
  {
    slug: "fun-and-educational",
    label: "Fun & Educational",
    description: "Engaging explainers, science, history, and curiosity-driven deep dives.",
    isCurated: true,
  },
  {
    slug: "fun-and-fitness",
    label: "Fun & Fitness",
    description: "Workouts, mobility, sports breakdowns, and active movement inspiration.",
    isCurated: true,
  },
  {
    slug: "philosophy-and-life",
    label: "Philosophy & Life",
    description: "Reflections on meaning, decision-making, ethics, and how to live well.",
    isCurated: true,
  },
  {
    slug: "learning-and-daily-vlog",
    label: "Learning & Daily Life Vlog",
    description: "Study-with-me sessions, routines, and grounded day-in-the-life vlogs.",
    isCurated: true,
  },
  {
    slug: "deep-focus-and-tech",
    label: "Deep Focus & Tech",
    description: "Software engineering, AI, systems thinking, and focused craft.",
    isCurated: true,
  },
  {
    slug: "mindfulness-and-habits",
    label: "Mindfulness & Habits",
    description: "Mental clarity, sustainable routines, journaling, and calm focus.",
    isCurated: true,
  },
];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeCategorySlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
}

export function isValidCategorySlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 32 && SLUG_REGEX.test(slug);
}

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

let seedPromise: Promise<void> | null = null;
let cachedCategories: Category[] | null = null;
const SEED_STORAGE_KEY = "showly_curated_categories_seeded_v1";

/**
 * Idempotently seeds the curated categories into Firestore in the background.
 */
export function ensureCuratedCategoriesSeeded(): Promise<void> {
  if (!db) return Promise.resolve();
  if (typeof window !== "undefined") {
    try {
      if (window.localStorage.getItem(SEED_STORAGE_KEY) === "1") {
        return Promise.resolve();
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
  if (seedPromise) return seedPromise;

  const firestore = db;
  seedPromise = (async () => {
    try {
      await Promise.all(
        CURATED_CATEGORIES.map(async (cat) => {
          const ref = doc(firestore, "categories", cat.slug);
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            await setDoc(ref, {
              slug: cat.slug,
              label: cat.label,
              description: cat.description,
              isCurated: true,
              createdAt: serverTimestamp(),
            });
          }
        })
      );
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(SEED_STORAGE_KEY, "1");
        } catch {
          // Ignore storage errors
        }
      }
    } catch {
      seedPromise = null;
    }
  })();

  return seedPromise;
}

export async function fetchAllCategories(canSeed = false): Promise<Category[]> {
  if (!db) {
    return CURATED_CATEGORIES;
  }

  if (canSeed) {
    // Non-blocking background seed so UI does not wait on 6 sequential/parallel checks
    void ensureCuratedCategoriesSeeded();
  }

  if (cachedCategories) {
    // Refresh in background and return cached list immediately
    void getDocs(collection(db, "categories"))
      .then((snap) => {
        if (!snap.empty) {
          cachedCategories = mergeCategoryDocs(snap);
        }
      })
      .catch(() => {});
    return cachedCategories;
  }

  try {
    const snap = await getDocs(collection(db, "categories"));
    if (snap.empty) {
      return CURATED_CATEGORIES;
    }
    cachedCategories = mergeCategoryDocs(snap);
    return cachedCategories;
  } catch {
    return CURATED_CATEGORIES;
  }
}

function mergeCategoryDocs(snap: {
  docs: Array<{ id: string; data: () => Record<string, unknown> }>;
}): Category[] {
  const map = new Map<string, Category>();
  for (const curated of CURATED_CATEGORIES) {
    map.set(curated.slug, curated);
  }

  for (const d of snap.docs) {
    const data = d.data();
    const slug = String(data.slug || d.id);
    map.set(slug, {
      slug,
      label: String(data.label || slug),
      description: String(data.description || ""),
      isCurated: Boolean(data.isCurated),
      createdBy: data.createdBy ? String(data.createdBy) : undefined,
      createdAt: data.createdAt ? toDate(data.createdAt) : undefined,
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isCurated !== b.isCurated) return a.isCurated ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
}

export async function fetchCategoryBySlug(slug: string): Promise<Category | null> {
  const curated = CURATED_CATEGORIES.find((c) => c.slug === slug);
  if (!db) return curated || null;

  try {
    const snap = await getDoc(doc(db, "categories", slug));
    if (snap.exists()) {
      const data = snap.data();
      return {
        slug: String(data.slug || snap.id),
        label: String(data.label || slug),
        description: String(data.description || ""),
        isCurated: Boolean(data.isCurated),
        createdBy: data.createdBy ? String(data.createdBy) : undefined,
        createdAt: data.createdAt ? toDate(data.createdAt) : undefined,
      };
    }
  } catch {
    // Fall back to curated list
  }
  return curated || null;
}

export async function createCategoryIfNew(params: {
  label: string;
  description?: string;
  createdBy: string;
}): Promise<Category> {
  const cleanLabel = params.label.trim().slice(0, 48);
  const slug = normalizeCategorySlug(cleanLabel);

  if (!isValidCategorySlug(slug)) {
    throw new Error("Enter a valid category name (letters/numbers, max 32-char slug).");
  }
  if (!db) {
    throw new Error("Firebase is not configured.");
  }

  const ref = doc(db, "categories", slug);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const data = existing.data();
    return {
      slug,
      label: String(data.label || cleanLabel),
      description: String(data.description || ""),
      isCurated: Boolean(data.isCurated),
      createdBy: data.createdBy ? String(data.createdBy) : undefined,
    };
  }

  const cleanDesc = (params.description || "").trim().slice(0, 140);
  await setDoc(ref, {
    slug,
    label: cleanLabel || slug,
    description: cleanDesc,
    isCurated: false,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  });

  const created: Category = {
    slug,
    label: cleanLabel || slug,
    description: cleanDesc,
    isCurated: false,
    createdBy: params.createdBy,
    createdAt: new Date(),
  };

  if (cachedCategories && !cachedCategories.some((c) => c.slug === slug)) {
    cachedCategories = [...cachedCategories, created];
  }

  return created;
}
