import { addVersion, db, record, viewDocument, viewVersion } from "../db";
import { DemoError, paginate, required, route, type DemoRequest } from "../http";
import { searchDocuments } from "../search";
import { upload } from "./upload";

const ROOT = "/workspaces/:workspace/documents";

function find({ params }: DemoRequest) {
  return required(
    db.documents.find(({ id, workspace_id }) => id === params.document && workspace_id === params.workspace),
    "Document",
  );
}

function findVersion(request: DemoRequest, number: number) {
  const document = find(request);
  return { document, version: required(document.versions.find((version) => version.number === number), "Version") };
}

export function registerDocumentRoutes() {
  route("POST", `${ROOT}/upload`, upload);
  route("GET", ROOT, ({ params, query }) => {
    const deleted = query.get("deleted") === "true";
    const documents = db.documents.filter(
      ({ workspace_id, deleted_at }) => workspace_id === params.workspace && Boolean(deleted_at) === deleted,
    );
    return paginate(documents.map(viewDocument), query);
  });
  route("GET", `${ROOT}/tags`, ({ params }) => {
    const documents = db.documents.filter(({ workspace_id, deleted_at }) => workspace_id === params.workspace && !deleted_at);
    return { data: { tags: [...new Set(documents.flatMap(({ tags }) => tags))].sort() } };
  });
  route("GET", `${ROOT}/:document`, (request) => viewDocument(find(request)));
  route("DELETE", `${ROOT}/:document`, (request) => {
    const document = find(request);
    document.deleted_at = new Date().toISOString();
    record(document.workspace_id, "document.deleted", document.id);
  });
  route("POST", `${ROOT}/:document/restore`, (request) => {
    const document = find(request);
    document.deleted_at = null;
    record(document.workspace_id, "document.restored", document.id);
    return viewDocument(document);
  });
  route("PUT", `${ROOT}/:document/tags`, (request) => {
    const document = find(request);
    document.tags = request.json<{ tags: string[] }>().tags.toSorted();
    record(document.workspace_id, "document.tags_updated", document.id);
    return viewDocument(document);
  });
  route("GET", `${ROOT}/:document/versions`, (request) => {
    const document = find(request);
    return paginate(document.versions.toReversed().map((version) => viewVersion(version, document)), request.query);
  });
  route("POST", `${ROOT}/:document/versions/:number/restore`, (request) => {
    const { document, version } = findVersion(request, Number(request.params.number));
    const { original_filename, extension, text, content, sha256, size, page_count, sheet_count } = version;
    const restored = addVersion(document, {
      filename: original_filename,
      extension,
      text,
      content,
      sha256,
      size,
      at: new Date(),
      ...(page_count ? { pages: page_count } : {}),
      ...(sheet_count ? { sheets: sheet_count } : {}),
    });
    record(document.workspace_id, "version.restored", document.id);
    return viewVersion(restored, document);
  });
  route("GET", `${ROOT}/:document/download`, (request) => {
    const { document, version } = findVersion(request, Number(request.query.get("version")));
    if (!version.content) throw new DemoError("demo_file", "This sample has no original file to download.", 404);
    record(document.workspace_id, "document.downloaded", document.id);
    return version.content;
  });
  route("GET", "/workspaces/:workspace/search", ({ params, query }) =>
    paginate(searchDocuments(params.workspace!, query), query),
  );
}
