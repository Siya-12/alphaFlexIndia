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
  return value.replace(/\s+/g, "").toLowerCase();
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function pickColumnValue(
  row: Record<string, unknown>,
  candidates: string[]
): string {
  for (const [key, val] of Object.entries(row)) {
    const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
    if (candidates.includes(cleanKey)) {
      return val == null ? "" : String(val).trim();
    }
  }
  return "";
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
      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        throw new Error("The uploaded Excel file has no sheets.");
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      if (rawRows.length === 0) {
        throw new Error("The uploaded Excel sheet is empty.");
      }

      const existingEmailSet = new Set(
        entries.map((entry) => normalizeEmail(entry.email))
      );
      const seenInFile = new Set<string>();

      const validRows: ParsedRow[] = [];
      const invalidRows: InvalidRow[] = [];
      const duplicateInFile: InvalidRow[] = [];
      const duplicateInDb: ParsedRow[] = [];

      rawRows.forEach((raw, idx) => {
        const rowNumber = idx + 2; // 1-indexed header + row
        const externalUserId = pickColumnValue(raw, [
          "userid",
          "user_id",
          "id",
        ]);
        const rawEmail = pickColumnValue(raw, ["email", "emailaddress", "mail"]);
        const contact = pickColumnValue(raw, [
          "contact",
          "phone",
          "mobile",
          "phonenumber",
        ]);
        const cleanEmail = normalizeEmail(rawEmail);

        if (!cleanEmail || !isValidEmail(cleanEmail)) {
          invalidRows.push({
            rowNumber,
            email: rawEmail || "(empty)",
            reason: rawEmail ? "Invalid email format" : "Missing email",
          });
          return;
        }

        if (seenInFile.has(cleanEmail)) {
          duplicateInFile.push({
            rowNumber,
            email: cleanEmail,
            reason: "Duplicate email in uploaded file",
          });
          return;
        }

        seenInFile.add(cleanEmail);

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
      });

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
      await loadEntries(selectedBrand);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove user");
    } finally {
      setRemovingId(null);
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
                      {[...preview.invalidRows, ...preview.duplicateInFile].map(
                        (item, idx) => (
                          <li key={idx}>
                            Row {item.rowNumber}: {item.email} — {item.reason}
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                )}

                {/* VALID ROWS PREVIEW TABLE */}
                {preview.validRows.length > 0 && (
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
                        {preview.validRows.map((row) => {
                          const alreadyExists = preview.duplicateInDb.some(
                            (d) => d.email === row.email
                          );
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
                )}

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
            <div className="overflow-hidden rounded-2xl border border-[#0E1B4D]/10 bg-white shadow-sm">
              <div className="border-b border-[#0E1B4D]/10 px-6 py-4">
                <h2 className="text-base font-bold text-[#0E1B4D]">
                  Authorized Users (
                  {BRAND_OPTIONS.find((b) => b.value === selectedBrand)?.label})
                </h2>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12 text-sm text-[#6B7280]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading access list...
                </div>
              ) : entries.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-[#6B7280]">
                  No users added to this brand&apos;s access list yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#0E1B4D]/10 bg-[#F7F8FA] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="py-3 px-5">User ID</th>
                        <th className="py-3 px-5">Email</th>
                        <th className="py-3 px-5">Contact</th>
                        <th className="py-3 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0E1B4D]/5">
                      {entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#F7F8FA]/60">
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
                              disabled={removingId === entry.id}
                              className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {removingId === entry.id ? "Removing..." : "Remove"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
