import { useEffect, useState } from 'react';

export function ClubCoverImage({
  fileId,
  accessToken,
  alt,
  className,
  style,
}: {
  fileId?: string | null;
  accessToken: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!fileId) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    fetch(`/api/v1/files/${fileId}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, accessToken]);

  if (!src) return null;
  return <img src={src} alt={alt} className={className} style={style} />;
}
