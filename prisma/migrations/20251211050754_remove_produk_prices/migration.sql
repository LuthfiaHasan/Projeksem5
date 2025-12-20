/*
  Warnings:

  - You are about to drop the column `hargaBeli` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `hargaJual` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `stok` on the `produk` table. All the data in the column will be lost.
  - Added the required column `hargaJual` to the `PembelianItem` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `pembelianitem` ADD COLUMN `hargaJual` INTEGER NOT NULL;

-- AlterTable
ALTER TABLE `produk` DROP COLUMN `hargaBeli`,
    DROP COLUMN `hargaJual`,
    DROP COLUMN `stok`;
