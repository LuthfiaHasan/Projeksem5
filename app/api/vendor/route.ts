import prisma from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";

// GET: tanpa id = ambil semua, dengan id = ambil satu
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (id) {
      const vendor = await prisma.vendor.findUnique({
        where: { id: Number(id) },
      });

      if (!vendor) {
        return NextResponse.json(
          { error: "Vendor tidak ditemukan" },
          { status: 404 }
        );
      }

      return NextResponse.json(vendor);
    }

    const semua = await prisma.vendor.findMany({
      orderBy: { id: "asc" },
    });
    return NextResponse.json(semua);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST: tambah vendor
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { nama, kontak, alamat } = body;

    if (!nama || !kontak || !alamat) {
      return NextResponse.json(
        { error: "Nama, kontak, dan alamat wajib diisi" },
        { status: 400 }
      );
    }

    const created = await prisma.vendor.create({
      data: { nama, kontak, alamat },
    });

    return NextResponse.json(created);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PUT: update vendor
export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "ID harus diberikan" },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { nama, kontak, alamat } = body;

    const updated = await prisma.vendor.update({
      where: { id: Number(id) },
      data: { nama, kontak, alamat },
    });

    return NextResponse.json(updated);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE: hapus vendor
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "ID harus diberikan" },
        { status: 400 }
      );
    }

    await prisma.vendor.delete({
      where: { id: Number(id) },
    });

    return NextResponse.json({ message: "Vendor dihapus" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
