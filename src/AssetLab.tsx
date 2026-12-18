import { useEffect, useRef, useState } from "react";
import { audit, frames, limit, peaks, size, textureBytes } from "./media.ts";
import { previousImage } from "./desktop.ts";
import type { Asset } from "./indexer.ts";
import "./lab.css";
type Picture = { url: string; width: number; height: number };
async function picture(blob: Blob): Promise<Picture> {
  if (blob.size > limit) throw Error("Over 16 MiB.");
  const url = URL.createObjectURL(blob),
    img = new Image();
  img.src = url;
  try {
    await img.decode();
    return { url, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    URL.revokeObjectURL(url);
    throw Error("Image format unavailable or unreadable.");
  }
}
async function measure(b: Blob) {
  const p = await picture(b);
  URL.revokeObjectURL(p.url);
  return p;
}
function Sound({ blob }: { blob: Blob }) {
  const [url, U] = useState(""),
    [bars, B] = useState<number[]>([]),
    [info, I] = useState("Decoding audio…");
  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(blob);
    U(url);
    const context = new OfflineAudioContext(1, 1, 44100);
    blob
      .arrayBuffer()
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        if (!active) return;
        B(peaks(buffer.getChannelData(0)));
        I(
          buffer.duration.toFixed(2) +
            " seconds / " +
            buffer.numberOfChannels +
            " channels / first channel waveform",
        );
      })
      .catch(() => {
        if (active) I("Waveform unavailable for this format.");
      });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return (
    <section>
      <h3>Audio preview</h3>
      <p>{info}</p>
      {bars.length > 0 && (
        <svg viewBox="0 0 800 180" role="img" aria-label="Audio waveform">
          {bars.map((v, i) => (
            <rect
              key={i}
              x={i * 4}
              width="3"
              y={89 - v * 88}
              height={2 + v * 176}
              fill="#65e5c4"
            />
          ))}
        </svg>
      )}
      {url && <audio controls src={url} />}
    </section>
  );
}
function Compare({
  image,
  path,
  root,
  log,
}: {
  image: Picture;
  path: string;
  root?: string;
  log: string;
}) {
  const [before, B] = useState<Picture>(),
    [error, E] = useState(""),
    [name, N] = useState("");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      if (before) URL.revokeObjectURL(before.url);
    },
    [before],
  );
  async function load(blob: Promise<Blob>, title: string) {
    const id = ++request.current;
    E("");
    B(undefined);
    N(title);
    try {
      const p = await picture(await blob);
      if (id !== request.current) URL.revokeObjectURL(p.url);
      else B(p);
    } catch (e) {
      if (id === request.current) E(String(e));
    }
  }
  return (
    <section>
      <h3>Compare revisions</h3>
      <div className="gameActions">
        {root && log && (
          <select
            aria-label="Git revision"
            value=""
            onChange={(e) => {
              const id = e.target.value;
              load(previousImage(root, id, path, limit), id.slice(0, 8));
            }}
          >
            <option value="" disabled>
              Choose Git revision
            </option>
            {log
              .trimEnd()
              .split("\n")
              .map((row) => {
                const [id, , ...title] = row.split("\t");
                return (
                  <option value={id} key={id}>
                    {id.slice(0, 8)} / {title.join(" ")}
                  </option>
                );
              })}
          </select>
        )}
        <label>
          Earlier image{" "}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) load(Promise.resolve(f), f.name);
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {before && (
        <div className="labPair">
          {[before, image].map((p, i) => (
            <div key={i}>
              <p>
                {i ? "Current" : name} / {p.width} × {p.height}
              </p>
              <img
                alt={i ? "Current revision" : "Previous revision"}
                src={p.url}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
function Sprite({
  a,
  img,
  root,
  log,
}: {
  a: Asset;
  img: Picture;
  root?: string;
  log: string;
}) {
  const [grid, G] = useState([0, 0]),
    [index, F] = useState(0),
    [fps, H] = useState(8),
    [playing, P] = useState(false);
  const { width: w, height: h } = img;
  const { source, list } = frames(
    w,
    h,
    a.slices,
    ...(grid as [number, number]),
  );
  const count = list.length,
    frame = list[index % count];
  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setInterval(() => F((i) => (i + 1) % count), 1000 / fps);
    return () => clearInterval(timer);
  }, [playing, count, fps]);
  function reset(g: number[]) {
    G(g);
    F(0);
    P(false);
  }
  return (
    <>
      <div className="labPair">
        <section>
          <div className="stage">
            {frame && (
              <svg
                viewBox={[frame.x, frame.y, frame.width, frame.height].join(
                  " ",
                )}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Sprite frame"
                style={{
                  width: Math.min(4096, (290 * frame.width) / frame.height),
                  height: "auto",
                  aspectRatio: frame.width + "/" + frame.height,
                }}
              >
                <image href={img.url} width={w} height={h} />
              </svg>
            )}
          </div>
          <div className="gameActions">
            <button disabled={count < 2} onClick={() => P(!playing)}>
              {playing ? "Pause" : "Play"}
            </button>
            <button
              disabled={count < 2}
              onClick={() => {
                P(false);
                F((index + 1) % count);
              }}
            >
              Next frame
            </button>
            <span>
              Frame {count ? (index % count) + 1 : 0} of {count}
            </span>
          </div>
          <label>
            Speed / {fps} FPS
            <input
              type="range"
              min="1"
              max="30"
              value={fps}
              onChange={(e) => H(+e.target.value)}
            />
          </label>
        </section>
        <section>
          <h3>Sprite sheet</h3>
          <img className="sheet" alt="Full texture" src={img.url} />
          <p>{source}</p>
          <div className="gameActions">
            {["Columns", "Rows"].map((v, i) => (
              <label key={v}>
                {v}
                <input
                  type="number"
                  min="1"
                  max="512"
                  value={grid[i] || ""}
                  placeholder="Auto"
                  onChange={(e) =>
                    reset(
                      grid.map((n, j) =>
                        j === i
                          ? Math.min(
                              512,
                              Math.max(1, Math.floor(+e.target.value)),
                            )
                          : n || 1,
                      ),
                    )
                  }
                />
              </label>
            ))}
            <button onClick={() => reset([0, 0])}>Auto</button>
          </div>
          <h3>Texture budget</h3>
          <p>
            {w} × {h} px / {size(a.size)} on disk
          </p>
          <p>
            RGBA32 / <b>{size(textureBytes(w, h))}</b>
          </p>
          <p>
            With full mip chain / <b>{size(textureBytes(w, h, true))}</b>
          </p>
          <small>
            {w > 2048 || h > 2048
              ? "Check the maximum import size and platform compression. "
              : ""}
            Estimates use source dimensions. Import settings can change memory
            use.
          </small>
        </section>
      </div>
      <Compare image={img} path={a.path} root={root} log={log} />
    </>
  );
}
function Preview({ a, root, log }: { a: Asset; root?: string; log: string }) {
  const [img, I] = useState<Picture>(),
    [sound, S] = useState<Blob>(),
    [error, E] = useState("");
  useEffect(() => {
    let active = true,
      p: Picture | undefined;
    async function read() {
      if (a.size > limit) throw Error("Preview limit is 16 MiB.");
      const b = await a.read();
      if (!active) return;
      if (b.size > limit) throw Error("Preview limit is 16 MiB.");
      if (a.kind === "Audio") {
        S(b);
        return;
      }
      p = await picture(b);
      if (active) I(p);
      else URL.revokeObjectURL(p.url);
    }
    read().catch((e) => {
      if (active) E(String(e));
    });
    return () => {
      active = false;
      if (p) URL.revokeObjectURL(p.url);
    };
  }, [a]);
  return error ? (
    <p role="alert">{error}</p>
  ) : sound ? (
    <Sound blob={sound} />
  ) : img ? (
    <Sprite a={a} img={img} root={root} log={log} />
  ) : (
    <p>Loading preview…</p>
  );
}
export function AssetLab({
  assets,
  root,
  log,
  initial,
  open,
}: {
  assets: Map<string, Asset>;
  root?: string;
  log: string;
  initial: string;
  open: (p: string) => void;
}) {
  const files = [...assets.values()],
    media = files.filter((a) => a.kind === "Images" || a.kind === "Audio");
  const [path, S] = useState(initial),
    [result, R] = useState<Awaited<ReturnType<typeof audit>>>(),
    [progress, P] = useState(0);
  const a =
    media.find((f) => f.path === path) ??
    media.find((f) => f.slices?.length) ??
    media.find((f) => f.path.includes("/Strips/")) ??
    media[0];
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    R(undefined);
    P(0);
    return () => controller.current?.abort();
  }, [assets]);
  async function run() {
    const c = new AbortController();
    controller.current = c;
    R(undefined);
    try {
      const report = await audit(files, c.signal, measure, (n) => {
        if (!c.signal.aborted) P(n);
      });
      if (!c.signal.aborted) R(report);
    } finally {
      if (!c.signal.aborted) P(0);
    }
  }
  return (
    <div className="gameplay lab">
      <div className="gameActions">
        {a && (
          <>
            <select
              aria-label="Media asset"
              value={a.path}
              onChange={(e) => S(e.target.value)}
            >
              {media.map((m) => (
                <option key={m.path}>{m.path}</option>
              ))}
            </select>
            <button onClick={() => open(a.path)}>Open in library</button>
          </>
        )}
        {progress ? (
          <button
            onClick={() => {
              controller.current?.abort();
              P(0);
            }}
          >
            Cancel ({progress}/{files.length})
          </button>
        ) : (
          <button
            className="primary"
            onClick={() =>
              run().catch((e) => {
                if (e.name !== "AbortError") console.error(e);
              })
            }
          >
            Audit assets
          </button>
        )}
      </div>
      {result && (
        <section>
          <h3>Project audit</h3>
          <p>
            {result.textures.length} textures /{" "}
            {size(result.textures.reduce((n, t) => n + t.bytes, 0))} estimated
            RGBA32 without mipmaps / {result.duplicates.length} duplicate groups
          </p>
          <small>
            Review the largest textures for oversized imports. Identical source
            bytes can have different import settings and references.
          </small>
          {result.duplicates.map((group) => (
            <div key={group[0]}>
              <h4>Matching SHA-256</h4>
              {group.map((p) => (
                <button key={p} onClick={() => open(p)}>
                  {p}
                </button>
              ))}
            </div>
          ))}
          <h4>Largest textures</h4>
          {result.textures.slice(0, 5).map((t) => (
            <button key={t.path} onClick={() => S(t.path)}>
              {t.path} / {size(t.bytes)}
            </button>
          ))}
          <details>
            <summary>Skipped files ({result.skipped.length})</summary>Over 16
            MiB, unreadable, changed or unsupported.
            {result.skipped.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </details>
        </section>
      )}
      {a ? (
        <Preview
          key={a.path + ":" + a.modified + ":" + a.size}
          a={a}
          root={root}
          log={log}
        />
      ) : (
        <p>
          No indexed images or audio. Audit assets to check other files for
          duplicates.
        </p>
      )}
    </div>
  );
}
