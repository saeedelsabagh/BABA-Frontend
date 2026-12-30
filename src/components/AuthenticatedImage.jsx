import { useEffect, useState } from "react";
import { authorizedMedia } from "../api/authorizedMedia.jsx";
export default function AuthenticatedImage({ src, alt, ...props }) {
 const [image, setImage] = useState(null), [failed, setFailed] = useState(false);
 const local = /^(blob:|data:image\/(png|jpeg|gif|webp|bmp);)/.test(src || "");
 useEffect(() => {
  if (!src || local) return;
  const controller = new AbortController(); let objectUrl;
  setFailed(false); setImage(null);
  authorizedMedia(src, controller.signal).then(blob => {
   if (controller.signal.aborted) return;
   objectUrl = URL.createObjectURL(blob); setImage({ src, url: objectUrl });
  }).catch(e => { if (e.name !== "AbortError") setFailed(true); });
  return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
 }, [src, local]);
 if (failed) return <span role="status">تعذر تحميل الصورة</span>;
 const resolved = local ? src : image?.src === src ? image.url : null;
 return resolved ? <img src={resolved} alt={alt} {...props} /> : <span role="status">جارٍ تحميل الصورة…</span>;
}
