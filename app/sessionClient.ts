import { toBlob } from "html-to-image";
export async function request(task: string, body?: any) {
  const blob = body instanceof Blob;
  const isSafeRetry =
    !body ||
    (!blob &&
      task === "club" &&
      ["read", "notifications", "memberProfile"].includes(body?.action));
  const maxAttempts = isSafeRetry ? 2 : 1;
  let lastErr: Error | undefined;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const r = await fetch("/api?task=" + task, {
        cache: "no-store",
        ...(body
          ? {
              method: "POST",
              headers: {
                "x-floorline": "room",
                ...(!blob ? { "Content-Type": "application/json" } : {}),
              },
              body: blob ? body : JSON.stringify(body),
            }
          : {}),
      });
      if (
        attempt + 1 < maxAttempts &&
        (r.status === 502 || r.status === 503 || r.status === 504)
      ) {
        await new Promise((res) =>
          setTimeout(res, 400 + Math.floor(Math.random() * 250)),
        );
        continue;
      }
      if (!r.headers.get("content-type")?.includes("json"))
        throw Error("The session service could not respond.");
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Could not save the round.");
      return data;
    } catch (e) {
      lastErr = e instanceof Error ? e : Error("Network error.");
      if (attempt + 1 < maxAttempts) {
        await new Promise((res) =>
          setTimeout(res, 400 + Math.floor(Math.random() * 250)),
        );
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr || Error("Request failed.");
}
export async function snapshot() {
  const hall = document.querySelector<HTMLElement>(".hall");
  if (!hall) throw Error("Chamber unavailable.");
  const blob = await toBlob(hall, {
    pixelRatio: Math.min(1, 1024 / hall.clientWidth),
    filter: (n) => n.tagName !== "VIDEO" && n.tagName !== "DIALOG",
    backgroundColor: "#052b21",
    style: { transform: "none" },
  });
  if (!blob) throw Error("Could not capture chamber.");
  const img = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  img.close();
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Screenshot unavailable."))),
      "image/jpeg",
      0.78,
    ),
  );
}
