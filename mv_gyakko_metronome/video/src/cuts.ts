export type PaletteMode = "dark" | "pre" | "chorus_red" | "chorus_white" | "outro_white";

export type MotifMode =
  | "cage_pendulum"      // Form 1: Glass cage + rigid clicking pendulum
  | "rail_rulers"        // Form 2: Elevated catenary gates + red calibration lasers
  | "cracking_rings"     // Form 3: 3 spinning tilted clock rings + cracking glass + grabbing needle
  | "shattered_arc"      // Form 4: Exploding glass shards + giant sweeping vermilion/white light baton arcs
  | "dawn_horizon_needle"; // Form 5: Calm dawn horizon arc rising to one solitary vertical red needle

export type CameraMode =
  | "click_zoom"
  | "dutch_push"
  | "whip_drop"
  | "fpv_tunnel"
  | "orbit_left"
  | "track_right"
  | "low_dolly"
  | "pan_dutch"
  | "zoom_heartbeat"
  | "orbit_tilt_rise"
  | "handheld_crack"
  | "grab_push"
  | "ramp_flash"
  | "chorus_fpv"
  | "chorus_orbit"
  | "chorus_crane"
  | "chorus_360"
  | "chorus_white_fpv"
  | "chorus_track_fast"
  | "chorus_low_crane"
  | "chorus_climax_whip"
  | "chorus_exit_crane"
  | "outro_orbit_back"
  | "outro_final_snap";

export type CharPreset =
  | "intro_silhouette"
  | "intro_eye_flash"
  | "stand_center"
  | "stand_right"
  | "stand_left"
  | "stand_low_focus"
  | "closeup_snap"
  | "reach_ready"
  | "reach_to_grab"
  | "grab_to_closeup"
  | "chorus_run_right"
  | "chorus_slash_hero"
  | "chorus_run_jump"
  | "chorus_flash_tri"
  | "chorus_run_left_sweep"
  | "chorus_grab_to_slash"
  | "chorus_climax_hero"
  | "chorus_exit_run"
  | "outro_turn"
  | "outro_fade_out";

export type LyricLayout =
  | "vert_left"
  | "horiz_right_block"
  | "diag_center_band"
  | "vert_right_split"
  | "split_top_bottom"
  | "crack_offset"
  | "corner_slam"
  | "expand_flash"
  | "chorus_mega_left"
  | "chorus_diag_slide"
  | "chorus_arc_center"
  | "chorus_asymmetric"
  | "chorus_full_sweep"
  | "chorus_beat_drop"
  | "chorus_climax_stack"
  | "outro_serene";

export interface CutDef {
  id: string;
  start: number;
  end: number;
  section: string;
  palette: PaletteMode;
  motif: MotifMode;
  camera: CameraMode;
  char: CharPreset;
  lyricId?: number;
  lyricLayout?: LyricLayout;
  showTitle?: "main" | "subtitle" | "break_banner" | "end_title";
}

export const CUTS: CutDef[] = [
  { id: "C01", start: 0.00,  end: 2.71,  section: "intro_clicks", palette: "dark",         motif: "cage_pendulum",       camera: "click_zoom",         char: "intro_silhouette" },
  { id: "C02", start: 2.71,  end: 4.96,  section: "intro_clicks", palette: "dark",         motif: "cage_pendulum",       camera: "dutch_push",         char: "intro_eye_flash" },
  { id: "C03", start: 4.96,  end: 6.09,  section: "intro_clicks", palette: "dark",         motif: "cage_pendulum",       camera: "whip_drop",          char: "intro_eye_flash" },
  { id: "C04", start: 6.09,  end: 9.09,  section: "intro_band",   palette: "dark",         motif: "rail_rulers",         camera: "fpv_tunnel",         char: "stand_center",         showTitle: "main" },
  { id: "C05", start: 9.09,  end: 12.09, section: "intro_band",   palette: "dark",         motif: "rail_rulers",         camera: "orbit_left",         char: "stand_center",         showTitle: "subtitle" },

  { id: "C06", start: 12.09, end: 15.10, section: "verse",        palette: "dark",         motif: "rail_rulers",         camera: "track_right",        char: "stand_right",          lyricId: 1,  lyricLayout: "vert_left" },
  { id: "C07", start: 15.10, end: 18.10, section: "verse",        palette: "dark",         motif: "rail_rulers",         camera: "low_dolly",          char: "stand_left",           lyricId: 2,  lyricLayout: "horiz_right_block" },
  { id: "C08", start: 18.10, end: 20.90, section: "verse",        palette: "dark",         motif: "rail_rulers",         camera: "pan_dutch",          char: "stand_low_focus",      lyricId: 3,  lyricLayout: "diag_center_band" },
  { id: "C09", start: 20.90, end: 24.09, section: "verse",        palette: "dark",         motif: "rail_rulers",         camera: "zoom_heartbeat",     char: "closeup_snap",         lyricId: 4,  lyricLayout: "vert_right_split" },

  { id: "C10", start: 24.09, end: 27.09, section: "pre_chorus",   palette: "pre",          motif: "cracking_rings",      camera: "orbit_tilt_rise",    char: "reach_ready",          lyricId: 5,  lyricLayout: "split_top_bottom" },
  { id: "C11", start: 27.09, end: 29.85, section: "pre_chorus",   palette: "pre",          motif: "cracking_rings",      camera: "handheld_crack",     char: "reach_ready",          lyricId: 6,  lyricLayout: "crack_offset" },
  { id: "C12", start: 29.85, end: 32.80, section: "pre_chorus",   palette: "pre",          motif: "cracking_rings",      camera: "grab_push",          char: "reach_to_grab",        lyricId: 7,  lyricLayout: "corner_slam" },
  { id: "C13", start: 32.80, end: 36.09, section: "pre_chorus",   palette: "pre",          motif: "cracking_rings",      camera: "ramp_flash",         char: "grab_to_closeup",      lyricId: 8,  lyricLayout: "expand_flash" },

  { id: "C14", start: 36.09, end: 39.20, section: "chorus_1",     palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_fpv",         char: "chorus_slash_hero",    lyricId: 9,  lyricLayout: "chorus_mega_left" },
  { id: "C15", start: 39.20, end: 42.30, section: "chorus_1",     palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_orbit",       char: "chorus_run_right",     lyricId: 10, lyricLayout: "chorus_diag_slide" },
  { id: "C16", start: 42.30, end: 45.09, section: "chorus_1",     palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_crane",       char: "chorus_run_jump",      lyricId: 11, lyricLayout: "chorus_arc_center" },
  { id: "C17", start: 45.09, end: 48.09, section: "chorus_break", palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_360",         char: "chorus_flash_tri",     showTitle: "break_banner" },
  { id: "C18", start: 48.09, end: 51.10, section: "chorus_2",     palette: "chorus_white", motif: "shattered_arc",       camera: "chorus_white_fpv",   char: "chorus_slash_hero",    lyricId: 12, lyricLayout: "chorus_asymmetric" },
  { id: "C19", start: 51.10, end: 54.20, section: "chorus_2",     palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_track_fast",  char: "chorus_run_left_sweep",lyricId: 13, lyricLayout: "chorus_full_sweep" },
  { id: "C20", start: 54.20, end: 57.20, section: "chorus_2",     palette: "chorus_white", motif: "shattered_arc",       camera: "chorus_low_crane",   char: "chorus_grab_to_slash", lyricId: 14, lyricLayout: "chorus_beat_drop" },
  { id: "C21", start: 57.20, end: 60.09, section: "chorus_2",     palette: "chorus_red",   motif: "shattered_arc",       camera: "chorus_climax_whip", char: "chorus_climax_hero",   lyricId: 15, lyricLayout: "chorus_climax_stack" },
  { id: "C22", start: 60.09, end: 62.90, section: "chorus_tag",   palette: "chorus_white", motif: "shattered_arc",       camera: "chorus_exit_crane",  char: "chorus_exit_run" },

  { id: "C23", start: 62.90, end: 66.50, section: "outro",        palette: "outro_white",  motif: "dawn_horizon_needle", camera: "outro_orbit_back",   char: "outro_turn",           lyricId: 16, lyricLayout: "outro_serene" },
  { id: "C24", start: 66.50, end: 74.80, section: "outro",        palette: "outro_white",  motif: "dawn_horizon_needle", camera: "outro_final_snap",   char: "outro_fade_out",       showTitle: "end_title" },
];

export function getCutAtTime(timeSec: number): CutDef {
  for (let i = CUTS.length - 1; i >= 0; i--) {
    if (timeSec >= CUTS[i].start) {
      return CUTS[i];
    }
  }
  return CUTS[0];
}
