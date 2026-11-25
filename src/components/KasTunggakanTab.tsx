"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatBulanSingkat } from "@/lib/iuran";
import type { KasTunggakanKkItem } from "./kas/types";

interface KasTunggakanTabProps {
  tunggakanList: KasTunggakanKkItem[];
  currentYm: string;
}

export default function KasTunggakanTab({
  tunggakanList,
  currentYm,
}: KasTunggakanTabProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredTunggakan = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tunggakanList;
    return tunggakanList.filter((item) =>
      item.namaKepalaKeluarga.toLowerCase().includes(q)
    );
  }, [tunggakanList, searchQuery]);

  return (
    <Card className="overflow-hidden animate-fade-in">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daftar Tunggakan Iuran Kepala Keluarga ({tunggakanList.length} KK)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Menampilkan nama kepala keluarga yang belum melunasi iuran s.d.{" "}
            {formatBulanSingkat(currentYm)} beserta bulan tunggakannya
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama kepala keluarga..."
              className="pl-9"
            />
          </div>
          {searchQuery !== "" && (
            <Button
              type="button"
              variant="outlineSky"
              size="xs"
              onClick={() => setSearchQuery("")}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {tunggakanList.length === 0 ? (
        <div className="p-10 text-center text-sm text-emerald-700 font-medium">
          Seluruh kepala keluarga telah melunasi iuran s.d. periode{" "}
          {formatBulanSingkat(currentYm)}.
        </div>
      ) : filteredTunggakan.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          Tidak ada nama kepala keluarga yang cocok dengan pencarian.
        </div>
      ) : (
        <>
          {/* Tampilan Mobile */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredTunggakan.map((item) => (
              <div key={item.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {item.namaKepalaKeluarga}
                  </p>
                  <Badge
                    variant="destructive"
                    className="whitespace-nowrap shrink-0"
                  >
                    Menunggak {item.tunggakanBulan.length} Bln
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1">
                  {item.tunggakanBulan.map((ym) => (
                    <span
                      key={ym}
                      className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold"
                    >
                      {formatBulanSingkat(ym)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Tampilan Tablet & Laptop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-sky-50/70 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4 font-bold">Nama Kepala Keluarga</th>
                  <th className="py-3 px-4 font-bold">Jumlah Tunggakan</th>
                  <th className="py-3 px-4 font-bold">Bulan Belum Dibayar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTunggakan.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-sky-50/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {item.namaKepalaKeluarga}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <Badge variant="destructive" className="py-1 text-xs">
                        Menunggak {item.tunggakanBulan.length} Bulan
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {item.tunggakanBulan.map((ym) => (
                          <span
                            key={ym}
                            className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs font-semibold"
                          >
                            {formatBulanSingkat(ym)}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
