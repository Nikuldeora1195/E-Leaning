const getEmbedUrl = (url = "") => {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) {
      return `https://www.youtube.com/embed/${parsed.pathname.replace("/", "")}`;
    }
    if (parsed.hostname.includes("youtube.com")) {
      const id = parsed.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}`;
      if (parsed.pathname.includes("/embed/")) return url;
    }
  } catch {
    return "";
  }
  return "";
};

const MediaPreview = ({ item }) => {
  const embedUrl = getEmbedUrl(item?.videoUrl);

  if (!item?.videoUrl && !item?.imageUrl) return null;

  return (
    <div className="space-y-4">
      {item.videoUrl && (
        <div className="overflow-hidden rounded-3xl border border-[#ece8f7] bg-white">
          {embedUrl ? (
            <iframe
              className="h-72 w-full"
              src={embedUrl}
              title={item.title || "Lesson Video"}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            ></iframe>
          ) : (
            <video controls className="h-72 w-full bg-black object-contain">
              <source src={item.videoUrl} />
              Your browser does not support the video tag.
            </video>
          )}
        </div>
      )}
      {item.imageUrl && (
        <img
          src={item.imageUrl}
          alt={item.title || "Lesson media"}
          className="max-h-105 w-full rounded-3xl border border-[#ece8f7] object-cover"
          onError={(e) => {
            e.target.style.display = "none";
          }}
        />
      )}
    </div>
  );
};

export default MediaPreview;
