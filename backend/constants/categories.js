const COURSE_CATEGORIES = [
  { slug: "development", label: "Web & Software Development" },
  { slug: "data-science", label: "Data Science & AI" },
  { slug: "design", label: "Design & UX" },
  { slug: "business", label: "Business & Management" },
  { slug: "cloud-devops", label: "Cloud & DevOps" },
  { slug: "cybersecurity", label: "Cybersecurity" },
  { slug: "other", label: "General / Other" },
];

const CATEGORY_SLUGS = COURSE_CATEGORIES.map((category) => category.slug);
const CATEGORY_SET = new Set(CATEGORY_SLUGS);
const CATEGORY_LABEL_MAP = new Map(
  COURSE_CATEGORIES.map((category) => [category.slug, category.label])
);

const isValidCategory = (value) =>
  typeof value === "string" && CATEGORY_SET.has(value.trim().toLowerCase());

const normalizeCategory = (value, fallback = "other") => {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase();
  return CATEGORY_SET.has(normalized) ? normalized : fallback;
};

const getCategoryLabel = (slug) =>
  CATEGORY_LABEL_MAP.get(slug) || "General / Other";

module.exports = {
  COURSE_CATEGORIES,
  CATEGORY_SLUGS,
  CATEGORY_SET,
  isValidCategory,
  normalizeCategory,
  getCategoryLabel,
};
