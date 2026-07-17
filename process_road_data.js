const fs = require('fs');
const path = require('path');

// 读取GeoJSON文件
const filePath = path.join(__dirname, 'data', 'true_data', 'road.geojson');
const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

// 处理每个道路特征
const processedFeatures = data.features.map(feature => {
  const properties = feature.properties;
  const name = properties.name || '';
  const length = properties.length || 0;
  
  // 根据道路名称和长度判断道路类型
  let roadType = '支路';
  let speedLimit = 0;
  let roadGrade = 3;
  
  // 主干道：有大道、高架路、大桥等名称，长度较长
  if (name.includes('大道') || name.includes('高架路') || name.includes('大桥') || length > 3000) {
    roadType = '主干道';
    speedLimit = Math.floor(Math.random() * 21) + 40; // 40-60km/h
    roadGrade = 1;
  }
  // 次干道：有名称但不是主干道，长度中等
  else if (name && length > 1000) {
    roadType = '次干道';
    speedLimit = Math.floor(Math.random() * 11) + 30; // 30-40km/h
    roadGrade = 2;
  }
  // 支路：无名称或长度较短
  else {
    speedLimit = Math.floor(Math.random() * 11) + 20; // 20-30km/h
    roadGrade = 3;
  }
  
  // 添加老年人行走速度（3-4km/h）
  const elderlyWalkingSpeed = Math.floor(Math.random() * 2) + 3;
  
  // 添加新字段
  return {
    ...feature,
    properties: {
      ...properties,
      road_type: roadType,
      speed_limit: speedLimit,
      road_grade: roadGrade,
      elderly_walking_speed: elderlyWalkingSpeed
    }
  };
});

// 生成新的GeoJSON数据
const processedData = {
  ...data,
  features: processedFeatures
};

// 写入处理后的文件
const outputPath = path.join(__dirname, 'data', 'true_data', 'road_processed.geojson');
fs.writeFileSync(outputPath, JSON.stringify(processedData, null, 2));

console.log('道路数据处理完成！');
console.log(`处理后的数据已保存到：${outputPath}`);

// 统计结果
const stats = {
  主干道: 0,
  次干道: 0,
  支路: 0
};

processedFeatures.forEach(feature => {
  const roadType = feature.properties.road_type;
  stats[roadType]++;
});

console.log('道路类型统计：');
console.log(stats);