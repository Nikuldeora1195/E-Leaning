import Badge from "./Badge";

const PageHeader = ({ badge, title, subtitle, actions }) => (
  <section className="lmx-card px-6 py-7 sm:px-8">
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 space-y-2.5">
        {badge && <Badge>{badge}</Badge>}
        <h1 className="break-words text-2xl font-semibold text-[#1b1433] sm:text-3xl">
          {title}
        </h1>
        {subtitle && (
          <p className="max-w-2xl text-sm leading-6 text-[#6e6785] sm:text-base">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {actions}
        </div>
      )}
    </div>
  </section>
);

export default PageHeader;
