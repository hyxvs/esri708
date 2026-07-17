import torch
import torch.nn as nn


class LSTMAttentionModel(nn.Module):
    """A simple LSTM + additive attention model for sequence prediction."""

    def __init__(
        self,
        input_dim: int,
        hidden_dim: int = 64,
        num_layers: int = 2,
        dropout: float = 0.2,
        output_dim: int = 1,
    ):
        super().__init__()
        self.input_dim = int(input_dim)
        self.hidden_dim = int(hidden_dim)
        self.num_layers = int(num_layers)
        self.dropout = float(dropout)
        self.output_dim = int(output_dim)

        lstm_dropout = self.dropout if self.num_layers > 1 else 0.0
        self.lstm = nn.LSTM(
            input_size=self.input_dim,
            hidden_size=self.hidden_dim,
            num_layers=self.num_layers,
            batch_first=True,
            dropout=lstm_dropout,
        )
        self.attention = nn.Linear(self.hidden_dim, 1)
        self.head = nn.Sequential(
            nn.Linear(self.hidden_dim, max(16, self.hidden_dim // 2)),
            nn.ReLU(),
            nn.Dropout(self.dropout),
            nn.Linear(max(16, self.hidden_dim // 2), self.output_dim),
        )

    def forward(self, x):
        # x: [batch, seq_len, input_dim]
        lstm_out, _ = self.lstm(x)
        attn_scores = self.attention(lstm_out).squeeze(-1)
        attn_weights = torch.softmax(attn_scores, dim=1)
        context = torch.sum(lstm_out * attn_weights.unsqueeze(-1), dim=1)
        output = self.head(context)
        return output.squeeze(-1), attn_weights

    def export_config(self):
        return {
            "input_dim": self.input_dim,
            "hidden_dim": self.hidden_dim,
            "num_layers": self.num_layers,
            "dropout": self.dropout,
            "output_dim": self.output_dim,
        }

