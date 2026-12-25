/** Strichzeichnungen auf einer Fläche von 24 × 24, Strichstärke und Farbe setzt `Icon`. */
export const ICON_PATHS = {
  people:
    'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.6-4 3-6 6.5-6s5.9 2 6.5 6M16 4.5a3.5 3.5 0 010 6.3M18 14.5c2 .8 3.2 2.6 3.5 5.5',
  joy: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 14c1 2 2.5 3 4 3s3-1 4-3M9 9v.5M15 9v.5',
  joyLow: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 15.5h7M9 9v.5M15 9v.5',
  joyHigh: 'M12 21a9 9 0 100-18 9 9 0 000 18zM7.5 13.5h9c-.5 2.5-2.3 4-4.5 4s-4-1.5-4.5-4zM9 9v.5M15 9v.5',
  sound: 'M4 10v4h4l5 4V6l-5 4zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11',
  search: 'M11 17a6 6 0 100-12 6 6 0 000 12zM15.5 15.5L20 20',
  home: 'M4 12l8-7 8 7M7 10v9h10v-9',
  menu: 'M4 7h16M4 12h16M4 17h16',
  pause: 'M9 5v14M15 5v14',
  next: 'M9 5l8 7-8 7z',
  previous: 'M15 5l-8 7 8 7z',
  jump: 'M12 19V6M6 12l6-6 6 6',
  glide: 'M3 12a9 9 0 0118 0zM12 3V2M12 12v7a2 2 0 004 0',
  back: 'M19 12H5M11 6l-6 6 6 6',
  city: 'M4 20V10l5-4 5 4v10M14 20v-7h6v7M8 20v-4h2v4',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  build: 'M12 5v14M5 12h14',
  road: 'M8 4L4 20M16 4l4 16M12 4v3M12 10.5v3M12 17v3',
  erase: 'M9 20h11M4.5 14.5l9-9.5 6 5.5L11 20H9z',
  check: 'M5 13l5 5 9-11',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8v.1',
  collection: 'M7 3h12v16H7zM4 7v14h11',
  button: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5v.1M14.5 9.5v.1M9.5 14.5v.1M14.5 14.5v.1',
  door: 'M6 21V4h12v17M3 21h18M14.5 12.5v.1',
  close: 'M6 6l12 12M18 6L6 18',
  leave: 'M10 4H5v16h5M14 8l5 4-5 4M19 12H9',
} as const;

export type IconName = keyof typeof ICON_PATHS;
