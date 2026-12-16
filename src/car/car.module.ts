import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ManufacturerModule } from 'src/manufacturer/manufacturer.module';
import { CarResolver } from './car.resolver';
import { CarService } from './car.service';
import { Car } from './entities/car.entity';
import { ManufacturerCarsResolver } from './manufacturer-cars.resolver';
import { EngineModule } from 'src/engine/engine.module';
import { EngineCarsResolver } from './engine-cars.resolver';
import { CarEngineOption } from './entities/car-engine-option.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Car, CarEngineOption]), ManufacturerModule, EngineModule],
  providers: [CarResolver, EngineCarsResolver, ManufacturerCarsResolver, CarService],
})
export class CarModule {}
