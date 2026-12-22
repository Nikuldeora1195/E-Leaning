const TONE_CLASSES = {
  primary: "bg-[#f3effe] text-[#5b21b6]",
  success: "bg-[#eaf9f0] text-[#157a49]",
  warning: "bg-[#fff5e8] text-[#a14b07]",
  danger: "bg-[#fef2f2] text-[#b42318]",
  neutral: "bg-[#f4f2f8] text-[#4a4263]",
};

const Badge = ({ children, tone = "primary", className = "" }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
      TONE_CLASSES[tone] || TONE_CLASSES.primary
    } ${className}`}
  >
    {children}
  </span>
);

export default Badge;
