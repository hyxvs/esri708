# LangChain + RAG + Agent 向量数据库方案

## 1. 项目分析

根据现有项目结构，这是一个社区养老服务的空间治理系统，主要功能包括：

- **空间数据管理**：老人、设施、社区、医院等点位数据
- **空间查询**：根据绘制的几何图形进行空间查询
- **空间分析**：
  - 风险分级分析
  - 多因子综合分析
  - 短缺分析
- **数据可视化**：热力图、分级渲染等

## 2. RAG 数据库设计

### 2.1 文档类型

| 文档类型 | 描述 | 来源 | 示例内容 |
|---------|------|------|----------|
| 空间分析报告 | 区域风险评估、短缺分析结果 | 后端API `/spatial/risk-assessment`、`/spatial/shortage-analysis` | 区域风险等级、短缺类型、优先级 |
| 养老服务政策 | 社区养老服务相关政策 | 外部文档 | 服务标准、补贴政策、申请流程 |
| 社区服务指南 | 社区服务中心服务内容 | 内部文档 | 服务项目、开放时间、联系方式 |
| 应急响应预案 | 老人紧急情况处理流程 | 内部文档 | 报警处理、急救流程、联系机制 |
| 老人照护知识 | 老人日常照护指南 | 外部文档 | 健康监测、饮食指导、心理关怀 |
| 设施使用说明 | 社区设施使用指南 | 内部文档 | 设施位置、使用方法、注意事项 |
| 空间规划建议 | 基于分析结果的规划建议 | 后端API分析结果 | 资源配置建议、服务优化方案 |

### 2.2 向量数据库结构

使用 **ChromaDB** 作为向量存储，文档结构设计如下：

```python
# 文档元数据结构
metadata = {
    "type": "空间分析报告",  # 文档类型
    "region": "社区A",        # 区域名称
    "created_at": "2026-04-22",  # 创建时间
    "source": "api",          # 数据来源
    "tags": ["风险评估", "养老服务"]  # 标签
}

# 文档内容结构
document = {
    "id": "unique_id",
    "content": "区域风险评估报告...",
    "metadata": metadata
}
```

### 2.3 向量嵌入模型

使用 **OpenAI Embedding API** 或 **HuggingFace 开源模型** 进行文本嵌入：

- 嵌入维度：1536（OpenAI text-embedding-ada-002）
- 文本分块大小：512 tokens
- 重叠大小：128 tokens

## 3. 模拟数据生成

### 3.1 空间分析报告数据

基于后端API返回的分析结果，生成结构化的分析报告：

```python
# 模拟空间分析报告数据
def generate_analysis_reports():
    regions = ["社区A", "社区B", "社区C", "社区D", "社区E"]
    reports = []
    
    for region in regions:
        # 风险评估报告
        risk_report = {
            "type": "空间分析报告",
            "region": region,
            "report_type": "风险评估",
            "content": f"{region}风险评估报告：\n" 
                      f"- 风险等级：{'高风险' if random.random() > 0.5 else '中风险'}\n" 
                      f"- 主要风险因素：{'老人密度高' if random.random() > 0.5 else '医疗资源不足'}\n" 
                      f"- 建议措施：增加养老服务设施，优化医疗资源配置",
            "created_at": "2026-04-22",
            "source": "api"
        }
        
        # 短缺分析报告
        shortage_report = {
            "type": "空间分析报告",
            "region": region,
            "report_type": "短缺分析",
            "content": f"{region}短缺分析报告：\n" 
                      f"- 短缺类型：{'医疗资源不足' if random.random() > 0.5 else '社区服务薄弱'}\n" 
                      f"- 优先级：{'高' if random.random() > 0.5 else '中'}\n" 
                      f"- 建议措施：{'增加医院点位' if random.random() > 0.5 else '扩建社区服务中心'}",
            "created_at": "2026-04-22",
            "source": "api"
        }
        
        reports.extend([risk_report, shortage_report])
    
    return reports
```

### 3.2 养老服务政策数据

```python
# 模拟养老服务政策数据
def generate_policy_documents():
    policies = [
        {
            "type": "养老服务政策",
            "title": "社区养老服务补贴政策",
            "content": "为支持社区养老服务发展，政府提供以下补贴：\n" 
                      "1. 新建养老服务设施补贴：每平方米1000元\n" 
                      "2. 运营补贴：每床位每月200元\n" 
                      "3. 特殊老人服务补贴：每人每月300元",
            "created_at": "2026-01-15",
            "source": "government"
        },
        {
            "type": "养老服务政策",
            "title": "居家养老服务标准",
            "content": "居家养老服务应包括以下内容：\n" 
                      "1. 生活照料：助餐、助浴、助洁\n" 
                      "2. 医疗护理：健康监测、用药指导\n" 
                      "3. 精神慰藉：聊天陪伴、心理疏导",
            "created_at": "2026-02-10",
            "source": "government"
        }
    ]
    return policies
```

### 3.3 社区服务指南数据

```python
# 模拟社区服务指南数据
def generate_service_guides():
    guides = [
        {
            "type": "社区服务指南",
            "title": "社区服务中心服务内容",
            "content": "社区服务中心提供以下服务：\n" 
                      "1. 日间照料：8:00-18:00，提供餐饮、娱乐\n" 
                      "2. 健康咨询：每周一、三、五上午\n" 
                      "3. 文化活动：每周二、四下午开展" ,
            "created_at": "2026-03-01",
            "source": "community"
        },
        {
            "type": "社区服务指南",
            "title": "老年人活动中心使用说明",
            "content": "老年人活动中心开放时间：\n" 
                      "- 周一至周五：8:30-17:30\n" 
                      "- 周六、周日：9:00-16:00\n" 
                      "提供棋牌、阅览、健身等活动设施",
            "created_at": "2026-03-15",
            "source": "community"
        }
    ]
    return guides
```

## 4. 实现方案

### 4.1 技术栈

- **向量数据库**：ChromaDB
- **嵌入模型**：OpenAI text-embedding-ada-002
- **LLM**：OpenAI GPT-4
- **框架**：LangChain
- **API**：FastAPI

### 4.2 系统架构

1. **数据采集层**：从后端API获取空间分析数据，从文档系统获取政策和指南
2. **处理层**：使用LangChain进行文本分块、嵌入生成
3. **存储层**：ChromaDB向量数据库
4. **检索层**：基于向量相似度的检索
5. **生成层**：LLM生成回答
6. **接口层**：FastAPI提供RESTful API

### 4.3 关键代码

```python
# 初始化向量数据库
from langchain.vectorstores import Chroma
from langchain.embeddings import OpenAIEmbeddings
from langchain.document_loaders import TextLoader
from langchain.text_splitter import CharacterTextSplitter

# 初始化嵌入模型
embeddings = OpenAIEmbeddings(api_key="your-api-key")

# 创建向量存储
vectorstore = Chroma(
    collection_name="spatial_governance",
    embedding_function=embeddings,
    persist_directory="./vector_db"
)

# 添加文档
def add_documents(documents):
    for doc in documents:
        # 文本分块
        text_splitter = CharacterTextSplitter(
            chunk_size=512,
            chunk_overlap=128
        )
        chunks = text_splitter.split_text(doc["content"])
        
        # 添加到向量库
        vectorstore.add_texts(
            texts=chunks,
            metadatas=[doc["metadata"] for _ in chunks]
        )

# 检索相关文档
def retrieve_documents(query, k=5):
    return vectorstore.similarity_search(
        query=query,
        k=k
    )
```

## 5. 应用场景

### 5.1 智能问答

- **用户问题**："社区A的风险等级是什么？"
- **系统流程**：
  1. 对问题进行向量嵌入
  2. 在向量库中检索相关文档
  3. 将检索结果与问题一起发送给LLM
  4. LLM生成回答

### 5.2 空间分析辅助

- **用户问题**："哪些区域医疗资源不足？"
- **系统流程**：
  1. 检索短缺分析报告
  2. 提取医疗资源不足的区域
  3. 生成分析结果

### 5.3 政策建议

- **用户问题**："如何改善社区B的养老服务？"
- **系统流程**：
  1. 检索社区B的分析报告
  2. 检索相关政策文档
  3. 生成针对性建议

## 6. 数据更新机制

- **定期更新**：每天从后端API获取最新分析结果
- **增量更新**：当有新政策或指南发布时及时更新
- **质量控制**：定期评估检索效果，调整嵌入模型和分块策略

## 7. 性能优化

- **向量索引优化**：使用HNSW索引加速检索
- **缓存机制**：缓存常见查询的结果
- **批处理**：批量处理文档嵌入
- **并行检索**：使用多线程提高检索速度

## 8. 部署建议

- **本地部署**：适合开发和测试环境
- **云服务**：使用AWS、Azure等云服务部署生产环境
- **容器化**：使用Docker容器化部署，便于扩展

## 9. 未来扩展

- **多模态支持**：添加图片、视频等多媒体内容
- **知识图谱**：构建养老服务领域知识图谱
- **个性化推荐**：基于用户历史查询进行个性化推荐
- **实时分析**：结合实时空间数据进行动态分析

## 10. 总结

本方案基于LangChain+RAG+Agent技术栈，为社区养老服务空间治理系统构建了一个智能知识库。通过向量数据库存储和检索相关文档，结合LLM生成高质量的回答和分析，为用户提供智能化的空间治理辅助工具。