import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { writeFile } from "fs/promises";
import path from "path";

/**
 * GET /api/produk-digital
 * Ambil semua produk digital
 */
export async function GET() {
  try {
    const list = await prisma.produkDigital.findMany({
      orderBy: { createdAt: "desc" },
    });

    const withTerjual = await Promise.all(
      list.map(async (d) => {
        const outAgg = await prisma.transaksiItem.aggregate({
          where: {
            produkDigitalId: d.id,
            transaksi: { NOT: { status: "BATAL" } },
          },
          _sum: { qty: true },
        });

        return {
          ...d,
          terjual: Number(outAgg._sum.qty ?? 0),
          type: "DIGITAL",
        };
      })
    );

    return NextResponse.json(withTerjual);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Gagal mengambil produk digital" },
      { status: 500 }
    );
  }
}


/**
 * POST /api/produk-digital
 * Tambah produk digital
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();

    const nama = formData.get("nama") as string;
    const hargaBeli = Number(formData.get("hargaBeli"));
    const hargaJual = Number(formData.get("hargaJual"));
    const image = formData.get("image") as File | null;

    if (!nama || !hargaBeli || !hargaJual) {
      return NextResponse.json(
        { error: "Data tidak lengkap" },
        { status: 400 }
      );
    }

    let imagePath: string | null = null;

    if (image) {
      const bytes = await image.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const fileName = `${Date.now()}-${image.name}`;
      const uploadDir = path.join(process.cwd(), "public/uploads");

      await writeFile(path.join(uploadDir, fileName), buffer);
      imagePath = `/uploads/${fileName}`;
    }

    const produk = await prisma.produkDigital.create({
      data: {
        nama,
        hargaBeli,
        hargaJual,
        image: imagePath,
      },
    });

    return NextResponse.json(produk);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Gagal menambahkan produk digital" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/produk-digital?id=1
 * Edit produk digital
 */
export async function PUT(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));

    if (!id) {
      return NextResponse.json(
        { error: "ID tidak valid" },
        { status: 400 }
      );
    }

    const formData = await req.formData();

    const nama = formData.get("nama") as string;
    const hargaBeli = Number(formData.get("hargaBeli"));
    const hargaJual = Number(formData.get("hargaJual"));
    const image = formData.get("image") as File | null;

    let imagePath: string | undefined;

    if (image) {
      const bytes = await image.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const fileName = `${Date.now()}-${image.name}`;
      const uploadDir = path.join(process.cwd(), "public/uploads");

      await writeFile(path.join(uploadDir, fileName), buffer);
      imagePath = `/uploads/${fileName}`;
    }

    const produk = await prisma.produkDigital.update({
      where: { id },
      data: {
        nama,
        hargaBeli,
        hargaJual,
        ...(imagePath && { image: imagePath }),
      },
    });

    return NextResponse.json(produk);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Gagal memperbarui produk digital" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/produk-digital?id=1
 */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));

    if (!id) {
      return NextResponse.json(
        { error: "ID tidak valid" },
        { status: 400 }
      );
    }

    await prisma.produkDigital.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Gagal menghapus produk digital" },
      { status: 500 }
    );
  }
}
