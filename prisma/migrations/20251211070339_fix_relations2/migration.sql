/*
  Warnings:

  - You are about to drop the column `hargaBeli` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `hargaJual` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the column `stok` on the `produk` table. All the data in the column will be lost.
  - You are about to drop the `stocklot` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `stocklot` DROP FOREIGN KEY `StockLot_pembelianId_fkey`;

-- DropForeignKey
ALTER TABLE `stocklot` DROP FOREIGN KEY `StockLot_produkId_fkey`;

-- AlterTable
ALTER TABLE `produk` DROP COLUMN `hargaBeli`,
    DROP COLUMN `hargaJual`,
    DROP COLUMN `stok`;

-- DropTable
DROP TABLE `stocklot`;
