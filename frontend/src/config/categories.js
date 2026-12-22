export const COURSE_CATEGORIES = [
  { slug: "development", label: "Web & Software Development" },
  { slug: "data-science", label: "Data Science & AI" },
  { slug: "design", label: "Design & UX" },
  { slug: "business", label: "Business & Management" },
  { slug: "cloud-devops", label: "Cloud & DevOps" },
  { slug: "cybersecurity", label: "Cybersecurity" },
  { slug: "other", label: "General / Other" },
];

const LABEL_MAP = new Map(
  COURSE_CATEGORIES.map((category) => [category.slug, category.label])
);

export const getCategoryLabel = (slug) =>
  LABEL_MAP.get(slug) || "General / Other";
