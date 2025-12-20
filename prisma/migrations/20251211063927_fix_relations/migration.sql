-- AlterTable
ALTER TABLE `produk` ADD COLUMN `hargaBeli` INTEGER NULL,
    ADD COLUMN `hargaJual` INTEGER NULL,
    ADD COLUMN `stok` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `StockLot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `produkId` INTEGER NOT NULL,
    `pembelianId` INTEGER NULL,
    `qty` INTEGER NOT NULL,
    `remaining` INTEGER NOT NULL,
    `hargaBeli` INTEGER NOT NULL,
    `hargaJual` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StockLot_produkId_idx`(`produkId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `StockLot` ADD CONSTRAINT `StockLot_produkId_fkey` FOREIGN KEY (`produkId`) REFERENCES `Produk`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StockLot` ADD CONSTRAINT `StockLot_pembelianId_fkey` FOREIGN KEY (`pembelianId`) REFERENCES `Pembelian`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
