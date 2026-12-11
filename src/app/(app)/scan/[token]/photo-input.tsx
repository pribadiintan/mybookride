"use client";
import { useState } from "react";

export function PhotoInput({ name = "photo" }: { name?: string }) {
  const [data, setData] = useState("");
  return (
    <div>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return setData("");
          const img = await createImageBitmap(f);
          const scale = Math.min(1, 900 / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          setData(c.toDataURL("image/jpeg", 0.6));
        }}
      />
      <input type="hidden" name={name} value={data} />
      {data && <img src={data} alt="Pratinjau foto" className="mt-2 h-28 rounded border object-cover" />}
    </div>
  );
}
