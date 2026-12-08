"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AttributeInputType,
  DepartmentItem,
  DeviceCategoryItem,
  LocationItem,
  LocationType,
} from "@/types";

interface MasterConfigPanelProps {
  categories: DeviceCategoryItem[];
  departments: DepartmentItem[];
  locations: LocationItem[];
}

export function MasterConfigPanel({
  categories,
  departments,
  locations,
}: MasterConfigPanelProps) {
  const router = useRouter();
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form tambah kategori
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catDoubleCheck, setCatDoubleCheck] = useState(false);

  // Form tambah atribut kategori
  const [attrCategoryId, setAttrCategoryId] = useState<number>(
    categories[0]?.id ?? 0
  );
  const [attrKey, setAttrKey] = useState("");
  const [attrLabel, setAttrLabel] = useState("");
  const [attrType, setAttrType] = useState<AttributeInputType>("TEXT");
  const [attrUnit, setAttrUnit] = useState("");
  const [attrOptions, setAttrOptions] = useState("");
  const [attrRequired, setAttrRequired] = useState(false);

  // Form tambah lokasi
  const [locDeptId, setLocDeptId] = useState<number>(departments[0]?.id ?? 0);
  const [locCode, setLocCode] = useState("");
  const [locName, setLocName] = useState("");
  const [locType, setLocType] = useState<LocationType>("OPERATIONAL");

  // Form tambah departemen
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");

  // Form tambah item checklist inspeksi
  const [chkCategoryId, setChkCategoryId] = useState<number>(
    categories[0]?.id ?? 0
  );
  const [chkCode, setChkCode] = useState("");
  const [chkLabel, setChkLabel] = useState("");
  const [chkDesc, setChkDesc] = useState("");

  async function postMaster(payload: Record<string, unknown>, okText: string) {
    setMessage(null);
    const res = await fetch("/api/admin/master", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: "error", text: data.error || "Gagal menyimpan data" });
      return false;
    }
    setMessage({ type: "success", text: okText });
    router.refresh();
    return true;
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    const ok = await postMaster(
      {
        type: "CATEGORY",
        code: catCode.toUpperCase(),
        name: catName,
        requiresDoubleCheck: catDoubleCheck,
      },
      "Kategori device baru berhasil ditambahkan."
    );
    if (ok) {
      setCatCode("");
      setCatName("");
      setCatDoubleCheck(false);
    }
  }

  async function handleAddAttr(e: FormEvent) {
    e.preventDefault();
    const ok = await postMaster(
      {
        type: "CATEGORY_ATTRIBUTE",
        categoryId: attrCategoryId,
        attrKey: attrKey.toLowerCase(),
        attrLabel,
        inputType: attrType,
        unit: attrUnit || null,
        selectOptionsRaw: attrOptions || null,
        isRequired: attrRequired,
      },
      "Atribut spesifik kategori berhasil ditambahkan."
    );
    if (ok) {
      setAttrKey("");
      setAttrLabel("");
      setAttrUnit("");
      setAttrOptions("");
      setAttrRequired(false);
    }
  }

  async function handleAddLocation(e: FormEvent) {
    e.preventDefault();
    const ok = await postMaster(
      {
        type: "LOCATION",
        departmentId: locDeptId,
        code: locCode.toUpperCase(),
        name: locName,
        locationType: locType,
      },
      "Lokasi baru berhasil ditambahkan."
    );
    if (ok) {
      setLocCode("");
      setLocName("");
    }
  }

  async function handleAddDept(e: FormEvent) {
    e.preventDefault();
    const ok = await postMaster(
      {
        type: "DEPARTMENT",
        code: deptCode.toUpperCase(),
        name: deptName,
      },
      "Departemen baru berhasil ditambahkan."
    );
    if (ok) {
      setDeptCode("");
      setDeptName("");
    }
  }

  async function handleToggleDoubleCheck(
    categoryId: number,
    nextValue: boolean
  ) {
    setMessage(null);
    const res = await fetch("/api/admin/master", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, requiresDoubleCheck: nextValue }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({
        type: "error",
        text: data.error || "Gagal memperbarui aturan double check",
      });
      return;
    }
    setMessage({
      type: "success",
      text: "Aturan double check kategori berhasil diperbarui.",
    });
    router.refresh();
  }

  async function handleAddChecklist(e: FormEvent) {
    e.preventDefault();
    const ok = await postMaster(
      {
        type: "CHECKLIST_ITEM",
        categoryId: chkCategoryId,
        itemCode: chkCode.toUpperCase(),
        itemLabel: chkLabel,
        description: chkDesc || null,
      },
      "Item checklist inspeksi berhasil ditambahkan."
    );
    if (ok) {
      setChkCode("");
      setChkLabel("");
      setChkDesc("");
    }
  }

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`p-3 border text-sm rounded ${
            message.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-red-50 border-red-300 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Daftar Kategori & Atributnya */}
      <div className="bg-white border border-slate-300 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            Kategori Device & Atribut Spesifik
          </h2>
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2.5">Kode</th>
              <th className="px-4 py-2.5">Nama Kategori</th>
              <th className="px-4 py-2.5">Aturan Double Check SHE</th>
              <th className="px-4 py-2.5">Atribut Spesifik</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="px-4 py-2.5 font-bold text-slate-900">
                  {cat.code}
                </td>
                <td className="px-4 py-2.5 text-slate-800">{cat.name}</td>
                <td className="px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span>
                      {cat.requiresDoubleCheck
                        ? "Wajib Double Check (Dept -> SHE)"
                        : "Standar (1 Tahap)"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleDoubleCheck(
                          cat.id,
                          !cat.requiresDoubleCheck
                        )
                      }
                      className="px-2 py-0.5 text-[11px] font-medium bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-700"
                    >
                      {cat.requiresDoubleCheck ? "Jadikan Standar" : "Wajibkan Double Check"}
                    </button>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-700">
                  {cat.attributes.length === 0
                    ? "-"
                    : cat.attributes
                        .map(
                          (a) =>
                            `${a.attrLabel} (${a.inputType}${
                              a.unit ? `, ${a.unit}` : ""
                            })`
                        )
                        .join("; ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Tambah Kategori */}
        <form
          onSubmit={handleAddCategory}
          className="bg-white border border-slate-300 rounded p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
            Tambah Kategori Device
          </h3>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kode Kategori (Kapital)
            </label>
            <input
              type="text"
              value={catCode}
              onChange={(e) => setCatCode(e.target.value)}
              required
              placeholder="Contoh: SPILL_KIT"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Kategori
            </label>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              required
              placeholder="Contoh: Spill Kit Kimia"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={catDoubleCheck}
              onChange={(e) => setCatDoubleCheck(e.target.checked)}
              className="h-4 w-4 border-slate-300 rounded"
            />
            Wajib Double Check PIC Tim SHE
          </label>
          <div>
            <button
              type="submit"
              className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded"
            >
              Simpan Kategori
            </button>
          </div>
        </form>

        {/* Tambah Atribut Kategori */}
        <form
          onSubmit={handleAddAttr}
          className="bg-white border border-slate-300 rounded p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
            Tambah Atribut Spesifik ke Kategori
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={attrCategoryId}
                onChange={(e) => setAttrCategoryId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Key Field (snake_case)
              </label>
              <input
                type="text"
                value={attrKey}
                onChange={(e) => setAttrKey(e.target.value)}
                required
                placeholder="Contoh: capacity_liter"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Label Tampilan
              </label>
              <input
                type="text"
                value={attrLabel}
                onChange={(e) => setAttrLabel(e.target.value)}
                required
                placeholder="Contoh: Kapasitas"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipe Input
              </label>
              <select
                value={attrType}
                onChange={(e) =>
                  setAttrType(e.target.value as AttributeInputType)
                }
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
              >
                <option value="TEXT">TEXT</option>
                <option value="NUMBER">NUMBER</option>
                <option value="SELECT">SELECT (Pilihan)</option>
                <option value="BOOLEAN">BOOLEAN (Ya/Tidak)</option>
                <option value="DATE">DATE</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Satuan (opsional)
              </label>
              <input
                type="text"
                value={attrUnit}
                onChange={(e) => setAttrUnit(e.target.value)}
                placeholder="kg / liter / meter"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Opsi SELECT (pisah koma)
              </label>
              <input
                type="text"
                value={attrOptions}
                onChange={(e) => setAttrOptions(e.target.value)}
                disabled={attrType !== "SELECT"}
                placeholder="INDOOR, OUTDOOR"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded disabled:bg-slate-100"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={attrRequired}
              onChange={(e) => setAttrRequired(e.target.checked)}
              className="h-4 w-4 border-slate-300 rounded"
            />
            Wajib diisi saat input device
          </label>
          <div>
            <button
              type="submit"
              className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded"
            >
              Simpan Atribut
            </button>
          </div>
        </form>
      </div>

      {/* Tambah Departemen & Lokasi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleAddDept}
          className="bg-white border border-slate-300 rounded p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
            Tambah Departemen
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              required
              placeholder="Kode (misal: QAC)"
              className="px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
            <input
              type="text"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              required
              placeholder="Nama Departemen"
              className="px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded"
          >
            Tambah Departemen
          </button>
        </form>

        <form
          onSubmit={handleAddLocation}
          className="bg-white border border-slate-300 rounded p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
            Tambah Lokasi Penempatan ({locations.length} terdaftar)
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={locDeptId}
              onChange={(e) => setLocDeptId(Number(e.target.value))}
              className="px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
            <select
              value={locType}
              onChange={(e) => setLocType(e.target.value as LocationType)}
              className="px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
            >
              <option value="OPERATIONAL">OPERATIONAL (Titik Pasang)</option>
              <option value="STORAGE">STORAGE (Gudang Cadangan)</option>
              <option value="VENDOR">VENDOR (Refill / Servis)</option>
            </select>
            <input
              type="text"
              value={locCode}
              onChange={(e) => setLocCode(e.target.value)}
              required
              placeholder="Kode Lokasi (LOC-PRD-03)"
              className="px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
            <input
              type="text"
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              required
              placeholder="Nama Lokasi"
              className="px-3 py-1.5 text-sm border border-slate-300 rounded"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded"
          >
            Tambah Lokasi
          </button>
        </form>
      </div>

      {/* Tambah Item Checklist Inspeksi */}
      <form
        onSubmit={handleAddChecklist}
        className="bg-white border border-slate-300 rounded p-4 space-y-3"
      >
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
          Tambah Item Checklist Pengecekan per Kategori
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={chkCategoryId}
            onChange={(e) => setChkCategoryId(Number(e.target.value))}
            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={chkCode}
            onChange={(e) => setChkCode(e.target.value)}
            required
            placeholder="Kode Item (misal: HY_PRESSURE)"
            className="px-3 py-1.5 text-sm border border-slate-300 rounded"
          />
          <input
            type="text"
            value={chkLabel}
            onChange={(e) => setChkLabel(e.target.value)}
            required
            placeholder="Nama Poin Pemeriksaan"
            className="px-3 py-1.5 text-sm border border-slate-300 rounded"
          />
          <input
            type="text"
            value={chkDesc}
            onChange={(e) => setChkDesc(e.target.value)}
            placeholder="Kriteria pemeriksaan (opsional)"
            className="px-3 py-1.5 text-sm border border-slate-300 rounded"
          />
        </div>
        <button
          type="submit"
          className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded"
        >
          Tambah Item Checklist
        </button>
      </form>
    </div>
  );
}
