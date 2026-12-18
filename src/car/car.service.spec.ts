import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { Country } from 'src/common/enums/country.enum';
import { Drivetrain } from 'src/common/enums/drivetrain.enum';
import { EnginePlacement } from 'src/common/enums/engine-placement.enum';
import { EngineLayout } from 'src/common/enums/engine-layout.enum';
import { Engine } from 'src/engine/engine.entity';
import { Manufacturer } from 'src/manufacturer/manufacturer.entity';
import { Car } from './entities/car.entity';
import { CarEngineOption } from './entities/car-engine-option.entity';
import { CarService } from './car.service';
import { CreateCarInput } from './dto/create-car.input';
import { UpdateCarInput } from './dto/update-car.input';

describe('CarService', () => {
  let service: CarService;

  // A fake repository for the single-query methods: each test decides what each mock returns.
  const repository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    findBy: jest.fn(),
    remove: jest.fn(),
  };

  // A fake EntityManager, handed to the transaction callback by the fake DataSource below.
  const manager = {
    create: jest.fn(),
    save: jest.fn(),
    preload: jest.fn(),
    delete: jest.fn(),
    upsert: jest.fn(),
  };
  const dataSource = { transaction: jest.fn() };

  const honda: Manufacturer = { id: 1, name: 'Honda', country: Country.JPN, cars: [], engines: [] };
  const k20: Engine = {
    id: 1,
    name: 'K20C1',
    displacementCc: 1996,
    cylinders: 4,
    stockPowerHp: 306,
    stockTorqueNm: 400,
    layout: EngineLayout.INLINE,
    isHybrid: false,
    manufacturerId: 1,
    manufacturer: honda,
    cars: [],
    carOptions: [],
  };

  const carFields = {
    name: 'Civic Type R',
    manufacturerId: 1,
    stockEngineId: 1,
    stockDrivetrain: Drivetrain.FWD,
    drivetrainOptions: [Drivetrain.FWD, Drivetrain.AWD],
    enginePlacement: EnginePlacement.FRONT,
  };
  const civicInput: CreateCarInput = { ...carFields, compatibleEngineIds: [2] };
  const civic: Car = { id: 1, ...carFields, manufacturer: honda, stockEngine: k20, engineOptions: [] };

  const option = (engineId: number) => ({ carId: 1, engineId });

  const duplicateEntryError = new QueryFailedError('INSERT ...', [], { code: 'ER_DUP_ENTRY' } as unknown as Error);

  // Mimics the MariaDB/mysql2 driver error for a failed foreign key; the message names the table and column.
  const foreignKeyError = (childTable: 'car' | 'car_engine_option', column: string, parentTable: string) => {
    const sqlMessage =
      'Cannot add or update a child row: a foreign key constraint fails ' +
      `(\`fh6\`.\`${childTable}\`, CONSTRAINT \`FK_${column}\` FOREIGN KEY (\`${column}\`) REFERENCES \`${parentTable}\` (\`id\`))`;
    return new QueryFailedError('INSERT ...', [], {
      code: 'ER_NO_REFERENCED_ROW_2',
      errno: 1452,
      message: sqlMessage,
      sqlMessage,
    } as unknown as Error);
  };
  const missingManufacturerError = foreignKeyError('car', 'manufacturer_id', 'manufacturer');
  const missingStockEngineError = foreignKeyError('car', 'stock_engine_id', 'engine');
  const missingCompatibleEngineError = foreignKeyError('car_engine_option', 'engine_id', 'engine');

  beforeEach(async () => {
    jest.resetAllMocks();

    // Run the callback right away with the fake manager, like a transaction that commits.
    dataSource.transaction.mockImplementation((callback: (m: typeof manager) => Promise<unknown>) => callback(manager));
    // create() just copies the data; save() gives a new car id 1 and returns option arrays as-is.
    manager.create.mockImplementation((_target: unknown, data: object) => ({ ...data }));
    manager.save.mockImplementation((entity: object) =>
      Promise.resolve(Array.isArray(entity) ? entity : { id: 1, ...entity }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        CarService,
        { provide: getRepositoryToken(Car), useValue: repository },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = moduleRef.get(CarService);
  });

  describe('create', () => {
    it('saves the car without compatibleEngineIds and returns it', async () => {
      const result = await service.create(civicInput);

      expect(result).toEqual({ id: 1, ...carFields });
      expect(manager.create).toHaveBeenCalledWith(Car, carFields);
      expect(manager.save).toHaveBeenNthCalledWith(1, carFields);
    });

    it('runs inside a single transaction', async () => {
      await service.create(civicInput);

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('saves an engine option for the stock engine and each compatible engine', async () => {
      await service.create(civicInput);

      expect(manager.create).toHaveBeenCalledWith(CarEngineOption, option(1));
      expect(manager.create).toHaveBeenCalledWith(CarEngineOption, option(2));
      expect(manager.save).toHaveBeenNthCalledWith(2, [option(1), option(2)]);
    });

    it('adds the stock engine only once when the client also lists it', async () => {
      await service.create({ ...civicInput, compatibleEngineIds: [2, 1, 3] });

      expect(manager.save).toHaveBeenNthCalledWith(2, [option(1), option(2), option(3)]);
    });

    it('saves only the stock engine option when no compatible engines are given', async () => {
      await service.create({ ...civicInput, compatibleEngineIds: [] });

      expect(manager.save).toHaveBeenNthCalledWith(2, [option(1)]);
    });

    it('adds the stock drivetrain to the drivetrain options when the client leaves it out', async () => {
      await service.create({ ...civicInput, drivetrainOptions: [Drivetrain.AWD] });

      expect(manager.create).toHaveBeenCalledWith(
        Car,
        expect.objectContaining({ drivetrainOptions: [Drivetrain.FWD, Drivetrain.AWD] }),
      );
    });

    it('adds the stock drivetrain only once when the client also lists it', async () => {
      await service.create({ ...civicInput, drivetrainOptions: [Drivetrain.AWD, Drivetrain.FWD] });

      expect(manager.create).toHaveBeenCalledWith(
        Car,
        expect.objectContaining({ drivetrainOptions: [Drivetrain.FWD, Drivetrain.AWD] }),
      );
    });

    it('saves only the stock drivetrain when no drivetrain options are given', async () => {
      await service.create({ ...civicInput, drivetrainOptions: [] });

      expect(manager.create).toHaveBeenCalledWith(
        Car,
        expect.objectContaining({ drivetrainOptions: [Drivetrain.FWD] }),
      );
    });

    it('throws ConflictException when the name already exists', async () => {
      manager.save.mockRejectedValueOnce(duplicateEntryError);

      await expect(service.create(civicInput)).rejects.toThrow(
        new ConflictException('Car "Civic Type R" already exists.'),
      );
    });

    it('throws NotFoundException naming the manufacturer when the manufacturer does not exist', async () => {
      manager.save.mockRejectedValueOnce(missingManufacturerError);

      await expect(service.create({ ...civicInput, manufacturerId: 999 })).rejects.toThrow(
        new NotFoundException('Manufacturer 999 not found.'),
      );
    });

    it('throws NotFoundException naming the engine when the stock engine does not exist', async () => {
      manager.save.mockRejectedValueOnce(missingStockEngineError);

      await expect(service.create({ ...civicInput, stockEngineId: 999 })).rejects.toThrow(
        new NotFoundException('Engine 999 not found.'),
      );
    });

    it('throws NotFoundException when a compatible engine does not exist', async () => {
      // The car insert succeeds; the engine option insert fails.
      manager.save.mockResolvedValueOnce({ id: 1, ...carFields }).mockRejectedValueOnce(missingCompatibleEngineError);

      await expect(service.create({ ...civicInput, compatibleEngineIds: [999] })).rejects.toThrow(
        new NotFoundException('One or more engine ids not found.'),
      );
    });

    it('rethrows other database errors unchanged', async () => {
      const otherError = new Error('connection lost');
      manager.save.mockRejectedValueOnce(otherError);

      await expect(service.create(civicInput)).rejects.toBe(otherError);
    });
  });

  describe('findAll', () => {
    it('returns every car', async () => {
      repository.find.mockResolvedValue([civic]);

      await expect(service.findAll()).resolves.toEqual([civic]);
    });
  });

  describe('findOne', () => {
    it('returns the car when it exists', async () => {
      repository.findOneBy.mockResolvedValue(civic);

      await expect(service.findOne(1)).resolves.toEqual(civic);
      expect(repository.findOneBy).toHaveBeenCalledWith({ id: 1 });
    });

    it('throws NotFoundException when it does not exist', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByManufacturer', () => {
    it('queries cars by manufacturer id', async () => {
      repository.findBy.mockResolvedValue([civic]);

      await expect(service.findByManufacturer(1)).resolves.toEqual([civic]);
      expect(repository.findBy).toHaveBeenCalledWith({ manufacturerId: 1 });
    });
  });

  describe('findByEngine', () => {
    it('queries cars by stock engine id', async () => {
      repository.findBy.mockResolvedValue([civic]);

      await expect(service.findByEngine(1)).resolves.toEqual([civic]);
      expect(repository.findBy).toHaveBeenCalledWith({ stockEngineId: 1 });
    });
  });

  describe('update', () => {
    // preload merges the input into the stored car, like TypeORM does.
    const preloadMerging = () =>
      manager.preload.mockImplementation((_target: unknown, fields: object) =>
        Promise.resolve({ ...civic, ...fields }),
      );

    it('saves and returns the merged car, leaving engine options alone when neither engine field is sent', async () => {
      preloadMerging();
      const updateInput: UpdateCarInput = { id: 1, name: 'Civic Type R (FL5)' };

      const result = await service.update(updateInput);

      expect(result).toEqual({ ...civic, name: 'Civic Type R (FL5)' });
      expect(manager.preload).toHaveBeenCalledWith(Car, updateInput);
      expect(manager.save).toHaveBeenCalledTimes(1);
      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('runs inside a single transaction', async () => {
      preloadMerging();

      await service.update({ id: 1, name: 'Civic Type R (FL5)' });

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    });

    it('does not pass compatibleEngineIds to preload', async () => {
      preloadMerging();

      await service.update({ id: 1, compatibleEngineIds: [3] });

      expect(manager.preload).toHaveBeenCalledWith(Car, { id: 1 });
    });

    it('replaces the engine options, keeping the stock engine, when compatibleEngineIds is sent', async () => {
      preloadMerging();

      await service.update({ id: 1, compatibleEngineIds: [3] });

      expect(manager.delete).toHaveBeenCalledWith(CarEngineOption, { carId: 1 });
      expect(manager.save).toHaveBeenLastCalledWith([option(1), option(3)]);
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('uses the new stock engine when both the stock engine and compatibleEngineIds are sent', async () => {
      preloadMerging();

      await service.update({ id: 1, stockEngineId: 2, compatibleEngineIds: [3, 2] });

      expect(manager.save).toHaveBeenLastCalledWith([option(2), option(3)]);
    });

    it('upserts an option for the new stock engine when only the stock engine changes', async () => {
      preloadMerging();

      await service.update({ id: 1, stockEngineId: 2 });

      expect(manager.upsert).toHaveBeenCalledWith(CarEngineOption, option(2), ['carId', 'engineId']);
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('keeps the stored drivetrain options when neither drivetrain field is sent', async () => {
      preloadMerging();

      await service.update({ id: 1, name: 'Civic Type R (FL5)' });

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          stockDrivetrain: Drivetrain.FWD,
          drivetrainOptions: [Drivetrain.FWD, Drivetrain.AWD],
        }),
      );
    });

    it('replaces the drivetrain options, keeping the stored stock drivetrain, when only the options are sent', async () => {
      preloadMerging();

      await service.update({ id: 1, drivetrainOptions: [Drivetrain.RWD] });

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ drivetrainOptions: [Drivetrain.FWD, Drivetrain.RWD] }),
      );
    });

    it('adds the new stock drivetrain to the stored options when only the stock drivetrain changes', async () => {
      preloadMerging();

      await service.update({ id: 1, stockDrivetrain: Drivetrain.RWD });

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          stockDrivetrain: Drivetrain.RWD,
          drivetrainOptions: [Drivetrain.RWD, Drivetrain.FWD, Drivetrain.AWD],
        }),
      );
    });

    it('uses the new stock drivetrain when both drivetrain fields are sent', async () => {
      preloadMerging();

      await service.update({ id: 1, stockDrivetrain: Drivetrain.AWD, drivetrainOptions: [Drivetrain.RWD] });

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          stockDrivetrain: Drivetrain.AWD,
          drivetrainOptions: [Drivetrain.AWD, Drivetrain.RWD],
        }),
      );
    });

    it('throws NotFoundException when preload resolves to undefined', async () => {
      manager.preload.mockResolvedValue(undefined);

      await expect(service.update({ id: 999, name: 'Ghost' })).rejects.toThrow(
        new NotFoundException('Car 999 not found.'),
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('throws ConflictException naming the new name when renaming to an existing name', async () => {
      preloadMerging();
      manager.save.mockRejectedValueOnce(duplicateEntryError);

      await expect(service.update({ id: 1, name: 'NSX' })).rejects.toThrow(
        new ConflictException('Car "NSX" already exists.'),
      );
    });

    it('throws NotFoundException naming the manufacturer when moving to one that does not exist', async () => {
      preloadMerging();
      manager.save.mockRejectedValueOnce(missingManufacturerError);

      await expect(service.update({ id: 1, manufacturerId: 999 })).rejects.toThrow(
        new NotFoundException('Manufacturer 999 not found.'),
      );
    });

    it('throws NotFoundException naming the engine when swapping to a stock engine that does not exist', async () => {
      preloadMerging();
      manager.save.mockRejectedValueOnce(missingStockEngineError);

      await expect(service.update({ id: 1, stockEngineId: 999 })).rejects.toThrow(
        new NotFoundException('Engine 999 not found.'),
      );
    });

    it('throws NotFoundException when a compatible engine does not exist', async () => {
      preloadMerging();
      manager.save.mockResolvedValueOnce(civic).mockRejectedValueOnce(missingCompatibleEngineError);

      await expect(service.update({ id: 1, compatibleEngineIds: [999] })).rejects.toThrow(
        new NotFoundException('One or more engine ids not found.'),
      );
    });

    it('rethrows other database errors unchanged', async () => {
      const otherError = new Error('connection lost');
      preloadMerging();
      manager.save.mockRejectedValueOnce(otherError);

      await expect(service.update({ id: 1, name: 'Civic Type R (FL5)' })).rejects.toBe(otherError);
    });
  });

  describe('remove', () => {
    it('returns true and calls repository.remove with the entity', async () => {
      repository.findOneBy.mockResolvedValue(civic);
      repository.remove.mockResolvedValue(civic);

      await expect(service.remove(1)).resolves.toBe(true);
      expect(repository.remove).toHaveBeenCalledWith(civic);
    });

    it('throws NotFoundException for an unknown id', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
      expect(repository.remove).not.toHaveBeenCalled();
    });
  });
});
