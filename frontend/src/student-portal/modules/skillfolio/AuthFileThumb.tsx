import { useEffect, useState } from 'react';

export function AuthFileThumb({
  fileId,
  accessToken,
  alt,
  className = 'skf-thumb',
}: {
  fileId: string | null | undefined;
  accessToken: string;
  alt: string;
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fileId) {
      setUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setUrl(objUrl);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [accessToken, fileId]);

  if (!url) return null;
  return <img src={url} alt={alt} className={className} loading="lazy" />;
}
