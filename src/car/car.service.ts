import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isDuplicateEntry } from 'src/common/database/is-duplicate-entry';
import { isForeignKeyNotFound } from 'src/common/database/is-foreign-key-not-found';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { Car } from './entities/car.entity';
import { CreateCarInput } from './dto/create-car.input';
import { UpdateCarInput } from './dto/update-car.input';
import { CarEngineOption } from './entities/car-engine-option.entity';

@Injectable()
export class CarService {
  constructor(
    @InjectRepository(Car)
    private readonly carRepository: Repository<Car>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createCarInput: CreateCarInput): Promise<Car> {
    const { compatibleEngineIds, ...carFields } = createCarInput;
    const engineIds = [...new Set([carFields.stockEngineId, ...compatibleEngineIds])];
    carFields.drivetrainOptions = [...new Set([carFields.stockDrivetrain, ...carFields.drivetrainOptions])];

    return this.dataSource.transaction(async (manager) => {
      try {
        const car = await manager.save(manager.create(Car, carFields));
        await manager.save(engineIds.map((engineId) => manager.create(CarEngineOption, { carId: car.id, engineId })));
        return car;
      } catch (error) {
        if (isDuplicateEntry(error)) {
          throw new ConflictException(`Car "${createCarInput.name}" already exists.`);
        } else if (isForeignKeyNotFound(error)) {
          const isMissingEngineError = (error as QueryFailedError).message.includes('`stock_engine_id`');
          if (isMissingEngineError) {
            throw new NotFoundException(`Engine ${createCarInput.stockEngineId} not found.`);
          } else if ((error as QueryFailedError).message.includes('`engine_id`')) {
            throw new NotFoundException(`One or more engine ids not found.`);
          } else {
            throw new NotFoundException(`Manufacturer ${createCarInput.manufacturerId} not found.`);
          }
        }
        throw error;
      }
    });
  }

  findAll(): Promise<Car[]> {
    return this.carRepository.find();
  }

  async findOne(id: number): Promise<Car> {
    const car = await this.carRepository.findOneBy({ id });
    if (!car) {
      throw new NotFoundException(`Car ${id} not found.`);
    }
    return car;
  }

  async update(updateCarInput: UpdateCarInput): Promise<Car> {
    const { compatibleEngineIds, ...carFields } = updateCarInput;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const preloaded = await manager.preload<Car>(Car, carFields);
        if (!preloaded) {
          throw new NotFoundException(`Car ${carFields.id} not found.`);
        }
        preloaded.drivetrainOptions = [...new Set([preloaded.stockDrivetrain, ...preloaded.drivetrainOptions])];
        const car = await manager.save(preloaded);

        if (compatibleEngineIds !== undefined) {
          const engineIds = [...new Set([car.stockEngineId, ...compatibleEngineIds])];
          await manager.delete(CarEngineOption, { carId: car.id });
          await manager.save(engineIds.map((engineId) => manager.create(CarEngineOption, { carId: car.id, engineId })));
        } else if (carFields.stockEngineId !== undefined) {
          await manager.upsert(CarEngineOption, { carId: car.id, engineId: car.stockEngineId }, ['carId', 'engineId']);
        }
        return car;
      });
    } catch (error) {
      if (isDuplicateEntry(error)) {
        const errorMessage = `Car "${updateCarInput.name}" already exists.`;
        throw new ConflictException(errorMessage);
      } else if (isForeignKeyNotFound(error)) {
        const isMissingEngineError = (error as QueryFailedError).message.includes('`stock_engine_id`');
        if (isMissingEngineError) {
          throw new NotFoundException(`Engine ${updateCarInput.stockEngineId} not found.`);
        } else if ((error as QueryFailedError).message.includes('`engine_id`')) {
          throw new NotFoundException(`One or more engine ids not found.`);
        } else {
          throw new NotFoundException(`Manufacturer ${updateCarInput.manufacturerId} not found.`);
        }
      }
      throw error;
    }
  }

  async remove(id: number): Promise<boolean> {
    const carToDelete = await this.findOne(id);
    await this.carRepository.remove(carToDelete);
    return true;
  }

  findByManufacturer(manufacturerId: number): Promise<Car[]> {
    return this.carRepository.findBy({ manufacturerId });
  }

  findByEngine(engineId: number): Promise<Car[]> {
    return this.carRepository.findBy({ stockEngineId: engineId });
  }
}
