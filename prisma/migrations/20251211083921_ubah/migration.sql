/*
  Warnings:

  - You are about to drop the column `hargaBeliTerakhir` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `hargaJualTerakhir` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `stok` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `tipe` on the `produk` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `produk` DROP COLUMN `hargaBeliTerakhir`,
    DROP COLUMN `hargaJualTerakhir`,
    DROP COLUMN `stok`,
    DROP COLUMN `tipe`;
