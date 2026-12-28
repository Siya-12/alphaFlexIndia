"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { Loader2, Plus, Trash2, Upload, Users } from "lucide-react";

type BrandKey = "MEESHO" | "VALMO" | "PLAIN_POLY";

type BrandAccessRow = {
  id: string;
  brand: "MEESHO" | "VALMO";
  externalUserId: string | null;
  email: string;
  contact: string | null;
  createdAt: string;
};

type ParsedRow = {
  rowNumber: number;
  externalUserId: string;
  email: string;
  contact: string;
};

type InvalidRow = {
  rowNumber: number;
  email: string;
  reason: string;
};

type UploadPreview = {
  fileName: string;
  validRows: ParsedRow[];
  invalidRows: InvalidRow[];
  duplicateInFile: InvalidRow[];
  duplicateInDb: ParsedRow[];
};

const BRAND_OPTIONS: { value: BrandKey; label: string }[] = [
  { value: "MEESHO", label: "Meesho" },
  { value: "VALMO", label: "Valmo" },
  { value: "PLAIN_POLY", label: "Plain Poly" },
];

const inputClass =
  "w-full rounded-xl border border-[#0E1B4D]/15 bg-white px-4 py-2.5 text-sm text-[#0E1B4D] placeholder:text-[#97A0AC] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15";

function normalizeEmail(value: string) {
  let clean = value.replace(/\s+/g, "").toLowerCase();
  clean = clean.replace(/@gmail,?com$/i, "@gmail.com");
  clean = clean.replace(/@gmail\.?$/i, "@gmail.com");
  clean = clean.replace(/@googlemail,?com$/i, "@googlemail.com");
  clean = clean.replace(/@googlemail\.?$/i, "@googlemail.com");
  return clean;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function findColumnIndex(
  headers: string[],
  exactCandidates: string[],
  partialKeywords: string[]
): number {
  for (let i = 0; i < headers.length; i++) {
    if (exactCandidates.includes(headers[i])) return i;
  }
  for (let i = 0; i < headers.length; i++) {
    if (
      headers[i] &&
      partialKeywords.some((kw) => headers[i].includes(kw))
    ) {
      return i;
    }
  }
  return -1;
}

function extractSheetRows(sheet: XLSX.WorkSheet) {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });

  // Find header row among the first 15 rows
  let headerRowIdx = -1;
  let emailColIdx = -1;
  let userIdColIdx = -1;
  let contactColIdx = -1;

  const scanLimit = Math.min(matrix.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const headers = row.map(normalizeHeader);
    const eIdx = findColumnIndex(
      headers,
      ["email", "emailid", "emailaddress", "mail", "mailid"],
      ["email", "mail"]
    );
    if (eIdx !== -1) {
      headerRowIdx = r;
      emailColIdx = eIdx;
      userIdColIdx = findColumnIndex(
        headers,
        ["userid", "id", "dcid", "dccode", "empid", "partnerid"],
        ["userid", "dcid", "dccode"]
      );
      contactColIdx = findColumnIndex(
        headers,
        [
          "contact",
          "phone",
          "mobile",
          "phonenumber",
          "contactno",
          "mobileno",
          "contactnumber",
          "mobilenumber",
        ],
        ["contact", "phone", "mobile"]
      );
      break;
    }
  }

  // Fallback: if no email header was found, detect whichever column holds valid emails
  let startRowIdx = headerRowIdx + 1;
  if (emailColIdx === -1) {
    const colHits = new Map<number, number>();
    const sampleLimit = Math.min(matrix.length, 25);
    for (let r = 0; r < sampleLimit; r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c] ?? "").trim();
        if (val && isValidEmail(val)) {
          colHits.set(c, (colHits.get(c) ?? 0) + 1);
        }
      }
    }
    let bestCol = -1;
    let bestCount = 0;
    for (const [col, count] of colHits.entries()) {
      if (count > bestCount) {
        bestCol = col;
        bestCount = count;
      }
    }
    if (bestCol !== -1) {
      emailColIdx = bestCol;
      const firstRowVal = String(matrix[0]?.[bestCol] ?? "").trim();
      startRowIdx = isValidEmail(firstRowVal) ? 0 : 1;
    } else {
      startRowIdx = 1;
    }
  }

  return { matrix, startRowIdx, emailColIdx, userIdColIdx, contactColIdx };
}

export default function UserAccessManager() {
  const [selectedBrand, setSelectedBrand] = useState<BrandKey>("MEESHO");
  const [entries, setEntries] = useState<BrandAccessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Manual add state
  const [manualEmail, setManualEmail] = useState("");
  const [manualUserId, setManualUserId] = useState("");
  const [manualContact, setManualContact] = useState("");
  const [addingManual, setAddingManual] = useState(false);

  // Excel upload + preview state
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [uploadMode, setUploadMode] = useState<"add" | "replace">("add");
  const [savingUpload, setSavingUpload] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRemoving, setBulkRemoving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const loadEntries = useCallback(async (brand: BrandKey) => {
    if (brand === "PLAIN_POLY") {
      setEntries([]);
      setLoading(false);
      setError("");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`/api/admin/user-access?brand=${brand}`, {
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load user access list");
      }

      setEntries(result.entries || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load user access list"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedBrand === "PLAIN_POLY") {
      return;
    }

    let cancelled = false;

    fetch(`/api/admin/user-access?brand=${selectedBrand}`, {
      cache: "no-store",
    })
      .then((res) =>
        res.json().then((result) => ({ ok: res.ok, result }))
      )
      .then(({ ok, result }) => {
        if (cancelled) return;

        if (!ok || !result?.success) {
          throw new Error(result?.message || "Failed to load user access list");
        }

        setEntries(result.entries || []);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load user access list"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBrand]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    try {
      setError("");
      setFeedback("");

      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });

      if (workbook.SheetNames.length === 0) {
        throw new Error("The uploaded Excel file has no sheets.");
      }

      // Pick the first sheet that has an email column (or fall back to sheet 0)
      let chosen = extractSheetRows(workbook.Sheets[workbook.SheetNames[0]]);
      if (chosen.emailColIdx === -1) {
        for (let s = 1; s < workbook.SheetNames.length; s++) {
          const candidate = extractSheetRows(
            workbook.Sheets[workbook.SheetNames[s]]
          );
          if (candidate.emailColIdx !== -1) {
            chosen = candidate;
            break;
          }
        }
      }

      const { matrix, startRowIdx, emailColIdx, userIdColIdx, contactColIdx } =
        chosen;

      if (matrix.length <= startRowIdx) {
        throw new Error("The uploaded Excel sheet is empty.");
      }

      const existingEmailSet = new Set(
        entries.map((entry) => normalizeEmail(entry.email))
      );

      const validRows: ParsedRow[] = [];
      const invalidRows: InvalidRow[] = [];
      const duplicateInFile: InvalidRow[] = [];
      const duplicateInDb: ParsedRow[] = [];

      for (let r = startRowIdx; r < matrix.length; r++) {
        const row = Array.isArray(matrix[r]) ? matrix[r] : [];
        const hasAnyValue = row.some(
          (cell) => String(cell ?? "").trim() !== ""
        );
        if (!hasAnyValue) {
          continue;
        }

        const rowNumber = r + 1;
        const externalUserId =
          userIdColIdx !== -1
            ? String(row[userIdColIdx] ?? "").trim()
            : "";
        const rawEmail =
          emailColIdx !== -1
            ? String(row[emailColIdx] ?? "").trim()
            : "";
        const contact =
          contactColIdx !== -1
            ? String(row[contactColIdx] ?? "").trim()
            : "";
        const cleanEmail = normalizeEmail(rawEmail);

        if (!cleanEmail || !isValidEmail(cleanEmail)) {
          invalidRows.push({
            rowNumber,
            email: rawEmail || "(empty)",
            reason: rawEmail ? "Invalid email format" : "Missing email",
          });
          continue;
        }

        const parsed: ParsedRow = {
          rowNumber,
          externalUserId,
          email: cleanEmail,
          contact,
        };

        validRows.push(parsed);

        if (existingEmailSet.has(cleanEmail)) {
          duplicateInDb.push(parsed);
        }
      }

      setPreview({
        fileName: file.name,
        validRows,
        invalidRows,
        duplicateInFile,
        duplicateInDb,
      });
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error ? err.message : "Failed to parse Excel file."
      );
    }
  }

  async function handleConfirmUpload() {
    if (!preview || preview.validRows.length === 0 || selectedBrand === "PLAIN_POLY") {
      return;
    }

    try {
      setSavingUpload(true);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/user-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: selectedBrand,
          mode: uploadMode,
          entries: preview.validRows.map((row) => ({
            externalUserId: row.externalUserId || null,
            email: row.email,
            contact: row.contact || null,
          })),
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to save uploaded list");
      }

      setPreview(null);
      setFeedback(result.message || "Access list updated.");
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save uploaded list"
      );
    } finally {
      setSavingUpload(false);
    }
  }

  async function handleManualAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedBrand === "PLAIN_POLY") return;

    const cleanEmail = normalizeEmail(manualEmail);
    if (!isValidEmail(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    try {
      setAddingManual(true);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/user-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: selectedBrand,
          mode: "add",
          entries: [
            {
              externalUserId: manualUserId.trim() || null,
              email: cleanEmail,
              contact: manualContact.trim() || null,
            },
          ],
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to add user");
      }

      setManualEmail("");
      setManualUserId("");
      setManualContact("");
      setFeedback(result.message || "User added to access list.");
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add user");
    } finally {
      setAddingManual(false);
    }
  }

  async function handleRemove(id: string) {
    try {
      setRemovingId(id);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/user-access", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to remove user");
      }

      setFeedback("User removed from access list.");
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove user");
    } finally {
      setRemovingId(null);
    }
  }

  async function handleRemoveSelected() {
    if (selectedIds.size === 0 || bulkRemoving) return;

    const count = selectedIds.size;
    if (!window.confirm(`Remove ${count} selected user(s) from ${selectedBrand}?`)) {
      return;
    }

    try {
      setBulkRemoving(true);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/user-access", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to remove selected users");
      }

      setSelectedIds(new Set());
      setFeedback(result.message || "Selected users removed from access list.");
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove selected users"
      );
    } finally {
      setBulkRemoving(false);
    }
  }

  async function handleRemoveAll() {
    if (entries.length === 0 || bulkRemoving || selectedBrand === "PLAIN_POLY") {
      return;
    }

    if (
      !window.confirm(
        `Remove ALL ${entries.length.toLocaleString()} authorized user(s) from ${selectedBrand}? This cannot be undone.`
      )
    ) {
      return;
    }

    try {
      setBulkRemoving(true);
      setError("");
      setFeedback("");

      const response = await fetch("/api/admin/user-access", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand: selectedBrand, removeAll: true }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to remove all users");
      }

      setSelectedIds(new Set());
      setCurrentPage(1);
      setFeedback(result.message || "All users removed from access list.");
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove all users"
      );
    } finally {
      setBulkRemoving(false);
    }
  }

  return (
    <main className="min-h-[calc(100vh-136px)] bg-[#F7F8FA] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* HEADER */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3D3FA1]">
            Admin Portal
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#0E1B4D]">
            User Access
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Control which users can view and buy Meesho and Valmo branded
            products. Plain Poly is open to all logged-in users.
          </p>
        </div>

        {/* BRAND SELECTOR */}
        <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <label
                htmlFor="access-brand-select"
                className="text-sm font-semibold text-[#0E1B4D]"
              >
                Brand
              </label>

              <select
                id="access-brand-select"
                value={selectedBrand}
                onChange={(e) => {
                  const next = e.target.value as BrandKey;
                  setSelectedBrand(next);
                  setPreview(null);
                  setFeedback("");
                  setError("");
                  if (next === "PLAIN_POLY") {
                    setEntries([]);
                    setLoading(false);
                  } else {
                    setLoading(true);
                  }
                }}
                className="h-11 min-w-[220px] rounded-xl border border-[#0E1B4D]/15 bg-white px-4 text-sm font-medium text-[#0E1B4D] outline-none transition focus:border-[#3D3FA1] focus:ring-2 focus:ring-[#3D3FA1]/15"
              >
                {BRAND_OPTIONS.map((brand) => (
                  <option key={brand.value} value={brand.value}>
                    {brand.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedBrand !== "PLAIN_POLY" && (
              <div className="text-sm text-[#6B7280]">
                {loading
                  ? "Loading..."
                  : `${entries.length} authorized email${
                      entries.length === 1 ? "" : "s"
                    }`}
              </div>
            )}
          </div>

          {feedback && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {feedback}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* PLAIN POLY NOTICE */}
        {selectedBrand === "PLAIN_POLY" ? (
          <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F7F8FA] text-[#3D3FA1]">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[#0E1B4D]">
              Plain Poly needs no list
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Everyone can view Plain Poly products, and all logged-in users can
              buy them.
            </p>
          </div>
        ) : (
          <>
            {/* EXCEL UPLOAD + MANUAL ADD */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* EXCEL UPLOAD */}
              <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#0E1B4D]">
                  Upload Excel Access List
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Upload an <code>.xlsx</code>, <code>.xls</code>, or{" "}
                  <code>.csv</code> file with columns:{" "}
                  <strong>User ID</strong>, <strong>Email</strong>,{" "}
                  <strong>Contact</strong>.
                </p>

                <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#0E1B4D]/20 bg-[#F7F8FA] px-4 py-6 text-center transition hover:border-[#3D3FA1]">
                  <Upload className="h-6 w-6 text-[#3D3FA1]" />
                  <span className="mt-2 text-sm font-semibold text-[#0E1B4D]">
                    Choose Excel file to preview
                  </span>
                  <span className="mt-1 text-xs text-[#6B7280]">
                    You will see a preview before anything is saved
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {/* MANUAL ADD SINGLE EMAIL */}
              <div className="rounded-2xl border border-[#0E1B4D]/10 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#0E1B4D]">
                  Add Single Email Manually
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Emails are matched ignoring case and spaces.
                </p>

                <form onSubmit={handleManualAdd} className="mt-4 space-y-3">
                  <input
                    type="email"
                    placeholder="Email address *"
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    className={inputClass}
                    required
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      placeholder="User ID (optional)"
                      value={manualUserId}
                      onChange={(e) => setManualUserId(e.target.value)}
                      className={inputClass}
                    />
                    <input
                      type="text"
                      placeholder="Contact (optional)"
                      value={manualContact}
                      onChange={(e) => setManualContact(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={addingManual}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0E1B4D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3D3FA1] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {addingManual ? "Adding..." : "Add Email"}
                  </button>
                </form>
              </div>
            </div>

            {/* EXCEL UPLOAD PREVIEW */}
            {preview && (
              <div className="rounded-2xl border border-[#3D3FA1]/30 bg-white p-6 shadow-sm space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#0E1B4D]">
                      Upload Preview: {preview.fileName}
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      {preview.validRows.length} valid ·{" "}
                      {preview.invalidRows.length} invalid ·{" "}
                      {preview.duplicateInFile.length} duplicate in file ·{" "}
                      {preview.duplicateInDb.length} already on list
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="self-start rounded-full border border-[#0E1B4D]/15 px-4 py-1.5 text-xs font-semibold text-[#0E1B4D] hover:bg-[#F7F8FA]"
                  >
                    Discard Preview
                  </button>
                </div>

                {/* MODE CHOICE: ADD OR REPLACE */}
                <div className="rounded-xl border border-[#0E1B4D]/10 bg-[#F7F8FA] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0E1B4D] mb-2">
                    How should this upload be applied?
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:gap-6 text-sm text-[#0E1B4D]">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="upload-mode"
                        value="add"
                        checked={uploadMode === "add"}
                        onChange={() => setUploadMode("add")}
                        className="accent-[#0E1B4D]"
                      />
                      <span>
                        <strong>Add</strong> to existing{" "}
                        {
                          BRAND_OPTIONS.find((b) => b.value === selectedBrand)
                            ?.label
                        }{" "}
                        list
                      </span>
                    </label>

                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="upload-mode"
                        value="replace"
                        checked={uploadMode === "replace"}
                        onChange={() => setUploadMode("replace")}
                        className="accent-[#0E1B4D]"
                      />
                      <span>
                        <strong>Replace</strong> entire{" "}
                        {
                          BRAND_OPTIONS.find((b) => b.value === selectedBrand)
                            ?.label
                        }{" "}
                        list
                      </span>
                    </label>
                  </div>
                </div>

                {/* INVALID / DUPLICATE REPORT */}
                {(preview.invalidRows.length > 0 ||
                  preview.duplicateInFile.length > 0) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
                    <p className="font-bold">
                      Skipped rows (invalid or duplicate in file):
                    </p>
                    <ul className="max-h-32 overflow-y-auto space-y-0.5">
                      {[...preview.invalidRows, ...preview.duplicateInFile]
                        .slice(0, 100)
                        .map((item, idx) => (
                          <li key={idx}>
                            Row {item.rowNumber}: {item.email} — {item.reason}
                          </li>
                        ))}
                    </ul>
                    {preview.invalidRows.length +
                      preview.duplicateInFile.length >
                      100 && (
                      <p className="pt-1 font-medium">
                        Showing first 100 of{" "}
                        {preview.invalidRows.length +
                          preview.duplicateInFile.length}{" "}
                        skipped rows.
                      </p>
                    )}
                  </div>
                )}

                {/* VALID ROWS PREVIEW TABLE */}
                {preview.validRows.length > 0 && (() => {
                  const duplicateDbSet = new Set(
                    preview.duplicateInDb.map((d) => d.email)
                  );
                  const visibleRows = preview.validRows.slice(0, 100);
                  return (
                    <div className="space-y-2">
                      <div className="max-h-60 overflow-auto rounded-xl border border-[#0E1B4D]/10">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F7F8FA] text-[#6B7280] uppercase">
                            <tr>
                              <th className="py-2.5 px-4">Row</th>
                              <th className="py-2.5 px-4">User ID</th>
                              <th className="py-2.5 px-4">Email</th>
                              <th className="py-2.5 px-4">Contact</th>
                              <th className="py-2.5 px-4">Note</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#0E1B4D]/5 bg-white">
                            {visibleRows.map((row) => {
                              const alreadyExists = duplicateDbSet.has(row.email);
                              return (
                                <tr key={row.rowNumber}>
                                  <td className="py-2 px-4 text-[#6B7280]">
                                    {row.rowNumber}
                                  </td>
                                  <td className="py-2 px-4 text-[#0E1B4D]">
                                    {row.externalUserId || "—"}
                                  </td>
                                  <td className="py-2 px-4 font-medium text-[#0E1B4D]">
                                    {row.email}
                                  </td>
                                  <td className="py-2 px-4 text-[#0E1B4D]">
                                    {row.contact || "—"}
                                  </td>
                                  <td className="py-2 px-4">
                                    {alreadyExists ? (
                                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                        Already on list
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                        New
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {preview.validRows.length > 100 && (
                        <p className="text-xs text-[#6B7280]">
                          Showing first 100 of{" "}
                          {preview.validRows.length.toLocaleString()} valid rows.
                          All valid rows will be saved when you confirm.
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleConfirmUpload}
                    disabled={savingUpload || preview.validRows.length === 0}
                    className="rounded-full bg-[#0E1B4D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3D3FA1] disabled:opacity-50"
                  >
                    {savingUpload
                      ? "Saving..."
                      : uploadMode === "replace"
                        ? "Confirm & Replace List"
                        : "Confirm & Add to List"}
                  </button>
                </div>
              </div>
            )}

            {/* CURRENT ACCESS LIST */}
            {(() => {
              const query = searchQuery.trim().toLowerCase();
              const filteredEntries = query
                ? entries.filter(
                    (e) =>
                      e.email.toLowerCase().includes(query) ||
                      (e.externalUserId ?? "").toLowerCase().includes(query) ||
                      (e.contact ?? "").toLowerCase().includes(query)
                  )
                : entries;
              const PAGE_SIZE = 100;
              const totalPages = Math.max(
                1,
                Math.ceil(filteredEntries.length / PAGE_SIZE)
              );
              const safePage = Math.min(currentPage, totalPages);
              const pageEntries = filteredEntries.slice(
                (safePage - 1) * PAGE_SIZE,
                safePage * PAGE_SIZE
              );
              const allFilteredSelected =
                filteredEntries.length > 0 &&
                filteredEntries.every((e) => selectedIds.has(e.id));

              const toggleSelectAllFiltered = () => {
                if (allFilteredSelected) {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    for (const e of filteredEntries) next.delete(e.id);
                    return next;
                  });
                } else {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    for (const e of filteredEntries) next.add(e.id);
                    return next;
                  });
                }
              };

              const toggleRow = (id: string) => {
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              };

              return (
                <div className="overflow-hidden rounded-2xl border border-[#0E1B4D]/10 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0E1B4D]/10 px-6 py-4">
                    <div>
                      <h2 className="text-base font-bold text-[#0E1B4D]">
                        Authorized Users (
                        {
                          BRAND_OPTIONS.find((b) => b.value === selectedBrand)
                            ?.label
                        }
                        ) · {entries.length.toLocaleString()}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {entries.length > 0 && (
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setCurrentPage(1);
                          }}
                          placeholder="Search email, ID, contact..."
                          className="rounded-xl border border-[#0E1B4D]/15 bg-white px-3 py-1.5 text-xs text-[#0E1B4D] placeholder:text-[#97A0AC] outline-none focus:border-[#3D3FA1]"
                        />
                      )}

                      {selectedIds.size > 0 && (
                        <button
                          type="button"
                          onClick={handleRemoveSelected}
                          disabled={bulkRemoving}
                          className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {bulkRemoving
                            ? "Removing..."
                            : `Remove Selected (${selectedIds.size})`}
                        </button>
                      )}

                      {entries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleRemoveAll}
                          disabled={bulkRemoving}
                          className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove All
                        </button>
                      )}
                    </div>
                  </div>

                  {loading ? (
                    <div className="flex items-center justify-center py-12 text-sm text-[#6B7280]">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading access list...
                    </div>
                  ) : filteredEntries.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-[#6B7280]">
                      {entries.length === 0
                        ? "No users added to this brand's access list yet."
                        : "No matching users found."}
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-[#0E1B4D]/10 bg-[#F7F8FA] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            <tr>
                              <th className="w-12 py-3 px-5">
                                <input
                                  type="checkbox"
                                  checked={allFilteredSelected}
                                  onChange={toggleSelectAllFiltered}
                                  aria-label="Select all authorized users"
                                  className="h-4 w-4 rounded border-[#0E1B4D]/25 accent-[#3D3FA1] cursor-pointer"
                                />
                              </th>
                              <th className="py-3 px-5">User ID</th>
                              <th className="py-3 px-5">Email</th>
                              <th className="py-3 px-5">Contact</th>
                              <th className="py-3 px-5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#0E1B4D]/5">
                            {pageEntries.map((entry) => {
                              const checked = selectedIds.has(entry.id);
                              return (
                                <tr
                                  key={entry.id}
                                  className={`hover:bg-[#F7F8FA]/60 ${
                                    checked ? "bg-[#3D3FA1]/[0.04]" : ""
                                  }`}
                                >
                                  <td className="py-3 px-5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleRow(entry.id)}
                                      aria-label={`Select ${entry.email}`}
                                      className="h-4 w-4 rounded border-[#0E1B4D]/25 accent-[#3D3FA1] cursor-pointer"
                                    />
                                  </td>
                                  <td className="py-3 px-5 text-[#6B7280]">
                                    {entry.externalUserId || "—"}
                                  </td>
                                  <td className="py-3 px-5 font-medium text-[#0E1B4D]">
                                    {entry.email}
                                  </td>
                                  <td className="py-3 px-5 text-[#6B7280]">
                                    {entry.contact || "—"}
                                  </td>
                                  <td className="py-3 px-5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleRemove(entry.id)}
                                      disabled={
                                        removingId === entry.id || bulkRemoving
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      {removingId === entry.id
                                        ? "Removing..."
                                        : "Remove"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {totalPages > 1 && (
                        <div className="flex items-center justify-between border-t border-[#0E1B4D]/10 px-6 py-3 text-xs text-[#6B7280]">
                          <span>
                            Showing {(safePage - 1) * PAGE_SIZE + 1}–
                            {Math.min(
                              safePage * PAGE_SIZE,
                              filteredEntries.length
                            )}{" "}
                            of {filteredEntries.length.toLocaleString()}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCurrentPage((p) => Math.max(1, p - 1))
                              }
                              disabled={safePage <= 1}
                              className="rounded-lg border border-[#0E1B4D]/15 px-3 py-1 font-semibold text-[#0E1B4D] disabled:opacity-40"
                            >
                              Previous
                            </button>
                            <span>
                              Page {safePage} of {totalPages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCurrentPage((p) =>
                                  Math.min(totalPages, p + 1)
                                )
                              }
                              disabled={safePage >= totalPages}
                              className="rounded-lg border border-[#0E1B4D]/15 px-3 py-1 font-semibold text-[#0E1B4D] disabled:opacity-40"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </div>
    </main>
  );
}
