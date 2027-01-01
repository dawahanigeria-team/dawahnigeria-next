"use client";

import { useEffect } from "react";
import { trackLectureView } from "./posthog";

type Props = {
  id: string;
  title: string;
  lecturer?: string;
  category?: string;
};

export function LectureViewTracker({ id, title, lecturer, category }: Props) {
  useEffect(() => {
    trackLectureView({ id, title, lecturer, category });
    // One view per lecture opened: re-renders after a comment or playlist
    // change must not count again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return null;
}
