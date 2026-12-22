const StatCard = ({ label, value, note, icon }) => (
  <div className="lmx-card min-w-0 p-5 sm:p-6">
    <div className="flex items-start justify-between gap-2">
      <p className="min-w-0 break-words text-sm font-medium text-[#6e6785]">
        {label}
      </p>
      {icon && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3effe] text-[#6d28d9]">
          {icon}
        </span>
      )}
    </div>
    <p className="mt-3 text-3xl font-semibold tracking-tight text-[#1b1433]">
      {value}
    </p>
    {note && (
      <p className="mt-1.5 break-words text-xs text-[#6e6785]">{note}</p>
    )}
  </div>
);

export default StatCard;
