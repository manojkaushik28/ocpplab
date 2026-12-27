const route = /^\/w\/([A-Za-z0-9-]+)\/e\/([A-Za-z0-9-]+)/.exec(location.pathname);
export const base = location.pathname.startsWith('/demo/workspace/') ? '/demo/workspace' : route ? `/w/${route[1]}/e/${route[2]}` : '';
export const api = route ? `/v1/workspaces/${route[1]}/environments/${route[2]}` : '';
