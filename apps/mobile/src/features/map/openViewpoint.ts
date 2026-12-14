type Viewpoint = { lat: number; lon: number; name: string; id?: string };
let pending: Viewpoint | null = null;

export const openViewpoint = {
  set(viewpoint: Viewpoint) {
    pending = viewpoint;
  },
  consume() {
    const viewpoint = pending;
    pending = null;
    return viewpoint;
  },
};
