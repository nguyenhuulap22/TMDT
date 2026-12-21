import React from 'react';
import { createObjectUrlLease } from '../services/imageUpload';

export function useObjectUrl(file) {
  const leaseRef = React.useRef(null);
  const [url, setUrl] = React.useState('');

  if (!leaseRef.current) {
    leaseRef.current = createObjectUrlLease();
  }

  React.useEffect(() => {
    const lease = leaseRef.current;
    const nextUrl = lease.replace(file);
    setUrl(nextUrl);
    return () => lease.clear(nextUrl);
  }, [file]);

  React.useEffect(() => () => leaseRef.current?.dispose(), []);

  return url;
}
